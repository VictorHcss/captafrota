import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import ColumnElement, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.cnpj import format_cnpj, is_valid_cnpj, normalize_cnpj
from app.core.config import get_settings
from app.core.permissions import (
    COMMERCIAL_ROLES,
    STATION_ROLES,
    STATION_SUPERVISOR_ROLES,
)
from app.integrations.storage import FileStorage
from app.models import Company, Lead, LeadDocument, LeadDocumentCategory, LeadOutcome, User
from app.repositories.company import CompanyRepository
from app.repositories.lead import LeadRepository
from app.repositories.station import StationRepository
from app.schemas.lead import CnpjCheck, LeadCreate, LeadStats
from app.services.errors import BusinessRuleError, NotFoundError
from app.services.uploads import validate_upload


def visibility_for(actor: User) -> list[ColumnElement[bool]]:
    """Quem vê quais captações.

    - Admin e área comercial: todas da organização.
    - Supervisores do posto (gerente, chefe de escritório, chefe de pista): as do seu posto.
    - Frentista: as que registrou e as que foram registradas em nome dele (responsável).
    """
    if actor.role in COMMERCIAL_ROLES:
        return []
    if actor.role in STATION_SUPERVISOR_ROLES:
        return [Lead.station_id == actor.station_id]
    return [or_(Lead.created_by_id == actor.id, Lead.referred_by_id == actor.id)]


class LeadService:
    def __init__(self, db: Session, storage: FileStorage | None = None) -> None:
        self.db = db
        self.storage = storage
        self.leads = LeadRepository(db)
        self.companies = CompanyRepository(db)
        self.stations = StationRepository(db)

    # ---------- Consulta ----------

    def check_cnpj(self, actor: User, raw: str) -> CnpjCheck:
        """Pré-verificação para o formulário: informa só se o CNPJ é válido e se já existe."""
        cnpj = normalize_cnpj(raw)
        valid = is_valid_cnpj(cnpj)
        exists = valid and self.companies.get_by_cnpj(actor.organization_id, cnpj) is not None
        return CnpjCheck(
            cnpj=cnpj, cnpj_formatted=format_cnpj(cnpj), valid=valid, exists=bool(exists)
        )

    def search(
        self,
        actor: User,
        *,
        outcome: LeadOutcome | None = None,
        station_id: uuid.UUID | None = None,
        company_id: uuid.UUID | None = None,
        query: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Lead], int]:
        return self.leads.search(
            actor.organization_id,
            visibility_for(actor),
            outcome=outcome,
            station_id=station_id,
            company_id=company_id,
            query=query,
            limit=limit,
            offset=offset,
        )

    def get(self, actor: User, lead_id: uuid.UUID, *, with_documents: bool = False) -> Lead:
        lead = self.leads.get(
            actor.organization_id, lead_id, visibility_for(actor), with_documents=with_documents
        )
        if lead is None:
            raise NotFoundError("Captação não encontrada.")
        return lead

    def stats(self, actor: User, days: int) -> LeadStats:
        since = datetime.now(UTC) - timedelta(days=days)
        counts = self.leads.count_by_outcome(actor.organization_id, visibility_for(actor), since)
        new = counts.get(LeadOutcome.NEW_COMPANY, 0)
        existing = counts.get(LeadOutcome.EXISTING_COMPANY, 0)
        return LeadStats(
            days=days, total=new + existing, new_company=new, existing_company=existing
        )

    # ---------- Registro ----------

    def create(self, actor: User, data: LeadCreate) -> Lead:
        station_id = self._resolve_station(actor, data.station_id)
        referred_by_id = self._resolve_referrer(actor, station_id, data.referred_by_id)
        company, outcome = self._find_or_create_company(actor.organization_id, data)

        lead = Lead(
            organization_id=actor.organization_id,
            station_id=station_id,
            created_by_id=actor.id,
            company_id=company.id,
            outcome=outcome,
            source="plataforma",
            cnpj=data.cnpj,
            legal_name=data.legal_name.strip(),
            trade_name=data.trade_name,
            contact_name=data.contact_name,
            phone=data.phone,
            email=str(data.email) if data.email else None,
            notes=data.notes,
            qualification=data.qualification,
            secondary_phone=data.secondary_phone,
            frequent_highway=data.frequent_highway,
            interest_level=data.interest_level,
            referred_by_id=referred_by_id,
        )
        self.leads.add(lead)
        # Toda captação vira um card na caixa de entrada comercial (kanban).
        from app.services.pipeline import DealService

        DealService(self.db).create_for_lead(lead, actor)
        self.db.commit()
        return self.get(actor, lead.id, with_documents=True)

    def _resolve_station(self, actor: User, requested: uuid.UUID | None) -> uuid.UUID:
        if actor.role in STATION_ROLES:
            # Perfis de posto sempre registram pelo próprio posto, mesmo que enviem outro.
            station_id = actor.station_id
        else:
            if requested is None:
                raise BusinessRuleError("Informe o posto de origem da captação.")
            station_id = requested
        station = self.stations.get(actor.organization_id, station_id) if station_id else None
        if station is None:
            raise BusinessRuleError("Posto de origem não encontrado.")
        if not station.is_active:
            raise BusinessRuleError("O posto de origem está inativo.")
        return station.id

    def _resolve_referrer(
        self, actor: User, station_id: uuid.UUID, requested: uuid.UUID | None
    ) -> uuid.UUID:
        """Funcionário responsável pela indicação.

        Padrão: quem registra. Supervisores do posto (e admin/comercial, ao registrar por um
        posto) podem indicar outro funcionário ativo **do posto de origem**; o frentista,
        não (sempre ele mesmo).
        """
        if requested is None or requested == actor.id:
            return actor.id
        if actor.role not in STATION_SUPERVISOR_ROLES and actor.role not in COMMERCIAL_ROLES:
            raise BusinessRuleError("Você só pode registrar indicações em seu próprio nome.")
        person = self.db.get(User, requested)
        if (
            person is None
            or person.organization_id != actor.organization_id
            or person.station_id != station_id
            or not person.is_active
        ):
            raise BusinessRuleError(
                "O funcionário responsável precisa ser da equipe ativa do posto de origem."
            )
        return person.id

    def _find_or_create_company(
        self, organization_id: uuid.UUID, data: LeadCreate
    ) -> tuple[Company, LeadOutcome]:
        existing = self.companies.get_by_cnpj(organization_id, data.cnpj)
        if existing is not None:
            # Cenário A: não cria segundo cadastro nem altera a ficha existente.
            return existing, LeadOutcome.EXISTING_COMPANY

        # Cenário B: cria o cadastro central com os dados informados.
        company = Company(
            organization_id=organization_id,
            cnpj=data.cnpj,
            legal_name=data.legal_name.strip(),
            trade_name=data.trade_name,
            contact_name=data.contact_name,
            phone=data.phone,
            email=str(data.email) if data.email else None,
        )
        try:
            with self.db.begin_nested():
                self.companies.add(company)
        except IntegrityError:
            # Outra captação do mesmo CNPJ foi registrada ao mesmo tempo.
            existing = self.companies.get_by_cnpj(organization_id, data.cnpj)
            if existing is None:
                raise
            return existing, LeadOutcome.EXISTING_COMPANY
        return company, LeadOutcome.NEW_COMPANY

    # ---------- Documentos ----------

    def add_document(
        self,
        actor: User,
        lead_id: uuid.UUID,
        filename: str | None,
        data: bytes,
        category: LeadDocumentCategory = LeadDocumentCategory.OTHER,
    ) -> LeadDocument:
        assert self.storage is not None
        settings = get_settings()
        lead = self.get(actor, lead_id)

        upload = validate_upload(data, filename)
        if self.leads.count_documents(lead.id) >= settings.max_documents_per_lead:
            raise BusinessRuleError(
                f"Limite de {settings.max_documents_per_lead} documentos por captação."
            )

        key = self.storage.save(actor.organization_id, upload.data, upload.kind.extension)
        document = LeadDocument(
            organization_id=actor.organization_id,
            lead_id=lead.id,
            uploaded_by_id=actor.id,
            category=category,
            original_name=upload.display_name,
            content_type=upload.kind.content_type,
            size_bytes=upload.size,
            storage_key=key,
        )
        try:
            self.leads.add(document)
            self.db.commit()
        except Exception:
            self.db.rollback()
            self.storage.delete(key)
            raise
        return document

    def get_document(
        self, actor: User, lead_id: uuid.UUID, document_id: uuid.UUID
    ) -> tuple[LeadDocument, Path]:
        assert self.storage is not None
        lead = self.get(actor, lead_id)
        document = self.leads.get_document(lead.id, document_id)
        if document is None:
            raise NotFoundError("Documento não encontrado.")
        path = self.storage.path_for(document.storage_key)
        if not path.is_file():
            raise NotFoundError("Arquivo do documento não está disponível.")
        return document, path

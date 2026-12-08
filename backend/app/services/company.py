import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.cnpj import InvalidCNPJError, format_cnpj, parse_cnpj
from app.integrations.storage import FileStorage
from app.models import Company, CompanyDocument, CompanyDocumentVersion, Lead
from app.repositories.company import CompanyRepository
from app.schemas.company import CommercialFormUpdate, CompanyCreate, CompanyUpdate
from app.services.errors import BusinessRuleError, ConflictError, NotFoundError


class CompanyService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.companies = CompanyRepository(db)

    def search(
        self, organization_id: uuid.UUID, query: str | None, limit: int, offset: int
    ) -> tuple[list[Company], int]:
        return self.companies.search(organization_id, query, limit, offset)

    def get(self, organization_id: uuid.UUID, company_id: uuid.UUID) -> Company:
        company = self.companies.get(organization_id, company_id)
        if company is None:
            raise NotFoundError("Empresa não encontrada.")
        return company

    def find_by_cnpj(self, organization_id: uuid.UUID, raw_cnpj: str) -> Company:
        """Base da verificação de duplicidade."""
        try:
            cnpj = parse_cnpj(raw_cnpj)
        except InvalidCNPJError as exc:
            raise BusinessRuleError(str(exc)) from exc
        company = self.companies.get_by_cnpj(organization_id, cnpj)
        if company is None:
            raise NotFoundError("Nenhuma empresa cadastrada com este CNPJ.")
        return company

    def create(self, organization_id: uuid.UUID, data: CompanyCreate) -> Company:
        if self.companies.get_by_cnpj(organization_id, data.cnpj) is not None:
            raise ConflictError(f"Já existe uma empresa com o CNPJ {format_cnpj(data.cnpj)}.")
        company = Company(
            organization_id=organization_id,
            cnpj=data.cnpj,
            legal_name=data.legal_name.strip(),
            **data.model_dump(exclude={"cnpj", "legal_name"}),
        )
        try:
            self.companies.add(company)
            self.db.commit()
        except IntegrityError as exc:
            # Corrida entre dois cadastros simultâneos do mesmo CNPJ.
            self.db.rollback()
            raise ConflictError(
                f"Já existe uma empresa com o CNPJ {format_cnpj(data.cnpj)}."
            ) from exc
        return company

    def update(
        self, organization_id: uuid.UUID, company_id: uuid.UUID, data: CompanyUpdate
    ) -> Company:
        company = self.get(organization_id, company_id)
        for field in data.model_fields_set:
            value = getattr(data, field)
            if field == "legal_name":
                if value is None:
                    continue
                value = value.strip()
            setattr(company, field, value)
        self.db.commit()
        return company

    def save_commercial_form(
        self, organization_id: uuid.UUID, company_id: uuid.UUID, data: CommercialFormUpdate
    ) -> Company:
        company = self.get(organization_id, company_id)
        company.commercial_form = dict(data.values)
        company.commercial_form_updated_at = datetime.now(UTC)
        self.db.commit()
        return company

    def delete(
        self, organization_id: uuid.UUID, company_id: uuid.UUID, storage: FileStorage
    ) -> None:
        """Exclui uma empresa cadastrada por engano.

        Bloqueado se houver captações: elas fazem parte do histórico dos postos e do
        comercial (o histórico é preservado). Documentos da empresa e seus
        arquivos são removidos junto.
        """
        company = self.get(organization_id, company_id)
        leads = self.db.scalar(select(func.count()).where(Lead.company_id == company.id)) or 0
        if leads:
            raise ConflictError(
                f"A empresa tem {leads} captação(ões) registrada(s) e não pode ser excluída, "
                "para preservar o histórico. Edite os dados se houver erro de cadastro."
            )
        keys = list(
            self.db.scalars(
                select(CompanyDocumentVersion.storage_key)
                .join(CompanyDocument, CompanyDocument.id == CompanyDocumentVersion.document_id)
                .where(CompanyDocument.company_id == company.id)
            )
        )
        self.db.execute(delete(CompanyDocument).where(CompanyDocument.company_id == company.id))
        self.db.delete(company)
        self.db.commit()
        # Arquivos só depois do commit: se o banco falhar, nada some do disco.
        for key in keys:
            storage.delete(key)

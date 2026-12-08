"""Regras dos documentos de empresas.

Segurança (resumo):
- Toda consulta filtra pela organização do usuário logado e pela empresa do caminho:
  um documento só é encontrado se pertencer àquela empresa E àquela organização.
- Só a área comercial acessa (as rotas exigem COMMERCIAL_ROLES); arquivar/restaurar
  exige COMPANY_MANAGER_ROLES.
- Arquivos validados por conteúdo (services/uploads.py) e gravados com nome gerado pelo
  servidor dentro da pasta da organização (integrations/storage.py).
"""

import uuid
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.integrations.storage import FileStorage
from app.models import (
    CompanyDocument,
    CompanyDocumentVersion,
    DocumentCategory,
    Lead,
    LeadDocument,
    Station,
    User,
)
from app.schemas.company_document import CATEGORY_LABELS, LeadDocumentRef
from app.services.company import CompanyService
from app.services.errors import BusinessRuleError, NotFoundError
from app.services.uploads import validate_upload

MAX_DOCUMENTS_PER_COMPANY = 100


class CompanyDocumentService:
    def __init__(self, db: Session, storage: FileStorage | None = None) -> None:
        self.db = db
        self.storage = storage
        self.companies = CompanyService(db)

    # ---------- consulta ----------

    def list(
        self, actor: User, company_id: uuid.UUID, *, include_archived: bool = False
    ) -> tuple[list[CompanyDocument], list[LeadDocumentRef]]:
        company = self.companies.get(actor.organization_id, company_id)
        stmt = (
            select(CompanyDocument)
            .where(
                CompanyDocument.organization_id == actor.organization_id,
                CompanyDocument.company_id == company.id,
            )
            .options(
                selectinload(CompanyDocument.created_by),
                selectinload(CompanyDocument.versions).selectinload(
                    CompanyDocumentVersion.uploaded_by
                ),
            )
            .order_by(CompanyDocument.category, CompanyDocument.title)
        )
        if not include_archived:
            stmt = stmt.where(CompanyDocument.archived_at.is_(None))
        documents = list(self.db.scalars(stmt))

        # Documentos que chegaram junto com as captações desta empresa (somente leitura).
        rows = self.db.execute(
            select(LeadDocument, Lead.station_id, User.full_name, Station.code)
            .join(Lead, Lead.id == LeadDocument.lead_id)
            .join(User, User.id == LeadDocument.uploaded_by_id)
            .join(Station, Station.id == Lead.station_id)
            .where(
                Lead.organization_id == actor.organization_id,
                Lead.company_id == company.id,
            )
            .order_by(LeadDocument.created_at.desc())
        ).all()
        from_leads = [
            LeadDocumentRef(
                id=doc.id,
                lead_id=doc.lead_id,
                original_name=doc.original_name,
                content_type=doc.content_type,
                size_bytes=doc.size_bytes,
                created_at=doc.created_at,
                uploaded_by=uploader,
                station_code=code,
            )
            for doc, _station_id, uploader, code in rows
        ]
        return documents, from_leads

    def get(self, actor: User, company_id: uuid.UUID, document_id: uuid.UUID) -> CompanyDocument:
        document = self.db.scalar(
            select(CompanyDocument)
            .where(
                CompanyDocument.id == document_id,
                CompanyDocument.company_id == company_id,
                CompanyDocument.organization_id == actor.organization_id,
            )
            .options(
                selectinload(CompanyDocument.created_by),
                selectinload(CompanyDocument.versions).selectinload(
                    CompanyDocumentVersion.uploaded_by
                ),
            )
            .execution_options(populate_existing=True)
        )
        if document is None:
            raise NotFoundError("Documento não encontrado.")
        return document

    def version_file(
        self, actor: User, company_id: uuid.UUID, document_id: uuid.UUID, version_id: uuid.UUID
    ) -> tuple[CompanyDocumentVersion, Path]:
        assert self.storage is not None
        document = self.get(actor, company_id, document_id)
        version = next((v for v in document.versions if v.id == version_id), None)
        if version is None:
            raise NotFoundError("Versão não encontrada.")
        path = self.storage.path_for(version.storage_key)
        if not path.is_file():
            raise NotFoundError("Arquivo do documento não está disponível.")
        return version, path

    # ---------- envio ----------

    def create(
        self,
        actor: User,
        company_id: uuid.UUID,
        *,
        category: DocumentCategory,
        title: str | None,
        filename: str | None,
        data: bytes,
    ) -> CompanyDocument:
        company = self.companies.get(actor.organization_id, company_id)
        upload = validate_upload(data, filename)
        count = (
            self.db.scalar(
                select(func.count()).where(
                    CompanyDocument.company_id == company.id,
                    CompanyDocument.archived_at.is_(None),
                )
            )
            or 0
        )
        if count >= MAX_DOCUMENTS_PER_COMPANY:
            raise BusinessRuleError("Limite de documentos desta empresa atingido.")

        clean_title = (title or "").strip() or CATEGORY_LABELS[category]
        document = CompanyDocument(
            organization_id=actor.organization_id,
            company_id=company.id,
            category=category,
            title=clean_title[:200],
            created_by_id=actor.id,
        )
        self.db.add(document)
        self.db.flush()
        self._add_version(actor, document, upload, version=1, note=None)
        return self.get(actor, company.id, document.id)

    def replace(
        self,
        actor: User,
        company_id: uuid.UUID,
        document_id: uuid.UUID,
        *,
        filename: str | None,
        data: bytes,
        note: str | None,
    ) -> CompanyDocument:
        document = self.get(actor, company_id, document_id)
        if document.archived_at is not None:
            raise BusinessRuleError("Restaure o documento antes de enviar uma nova versão.")
        upload = validate_upload(data, filename)
        next_version = (document.versions[0].version if document.versions else 0) + 1
        document.updated_at = datetime.now(UTC)
        self._add_version(
            actor, document, upload, version=next_version, note=(note or "").strip() or None
        )
        return self.get(actor, company_id, document.id)

    def _add_version(self, actor: User, document: CompanyDocument, upload, *, version: int, note):
        assert self.storage is not None
        key = self.storage.save(actor.organization_id, upload.data, upload.kind.extension)
        self.db.add(
            CompanyDocumentVersion(
                organization_id=actor.organization_id,
                document_id=document.id,
                version=version,
                original_name=upload.display_name,
                content_type=upload.kind.content_type,
                size_bytes=upload.size,
                storage_key=key,
                uploaded_by_id=actor.id,
                note=note,
                created_at=datetime.now(UTC),
            )
        )
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            self.storage.delete(key)  # não deixa arquivo órfão no disco
            raise

    # ---------- organização ----------

    def update(
        self,
        actor: User,
        company_id: uuid.UUID,
        document_id: uuid.UUID,
        *,
        title: str | None,
        category: DocumentCategory | None,
    ) -> CompanyDocument:
        document = self.get(actor, company_id, document_id)
        if title is not None:
            document.title = title.strip()
        if category is not None:
            document.category = category
        self.db.commit()
        return self.get(actor, company_id, document.id)

    def set_archived(
        self, actor: User, company_id: uuid.UUID, document_id: uuid.UUID, archived: bool
    ) -> CompanyDocument:
        document = self.get(actor, company_id, document_id)
        if archived:
            document.archived_at = datetime.now(UTC)
            document.archived_by_id = actor.id
        else:
            document.archived_at = None
            document.archived_by_id = None
        self.db.commit()
        return self.get(actor, company_id, document.id)

"""Documentos das empresas, com categorias e histórico de versões.

Estrutura:
    Company 1───N CompanyDocument 1───N CompanyDocumentVersion

- CompanyDocument é a "pasta" de um documento (ex.: "Contrato social"), com categoria,
  título e situação (ativo/arquivado).
- CompanyDocumentVersion é cada arquivo enviado para ele. Substituir um documento cria
  uma nova versão; as anteriores continuam disponíveis (histórico).
- Arquivar esconde o documento da lista principal, sem apagar arquivos nem versões.

Os arquivos ficam no storage (FileStorage); o banco guarda só metadados e a chave.
"""

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.user import User


class DocumentCategory(enum.StrEnum):
    CARTAO_CNPJ = "cartao_cnpj"
    CONTRATO_SOCIAL = "contrato_social"
    DOCUMENTO_SOCIOS = "documento_socios"
    COMPROVANTE_ENDERECO = "comprovante_endereco"
    CADASTRO_CREDITO = "cadastro_credito"
    CONTRATO_COMERCIAL = "contrato_comercial"
    OUTROS = "outros"


class CompanyDocument(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    __tablename__ = "company_documents"

    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[DocumentCategory] = mapped_column(
        Enum(
            DocumentCategory,
            name="document_category",
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    created_by_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    archived_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )

    created_by: Mapped[User] = relationship(foreign_keys=[created_by_id], lazy="raise")
    versions: Mapped[list["CompanyDocumentVersion"]] = relationship(
        back_populates="document",
        lazy="raise",
        order_by="CompanyDocumentVersion.version.desc()",
        cascade="all, delete-orphan",
    )


class CompanyDocumentVersion(UUIDPrimaryKeyMixin, TenantMixin, Base):
    __tablename__ = "company_document_versions"
    __table_args__ = (
        UniqueConstraint("document_id", "version", name="uq_company_document_versions_number"),
    )

    document_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("company_documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    # Motivo da substituição ("documento vencido", "versão assinada"…), opcional.
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    document: Mapped[CompanyDocument] = relationship(back_populates="versions", lazy="raise")
    uploaded_by: Mapped[User] = relationship(lazy="raise")

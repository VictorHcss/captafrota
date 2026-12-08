import enum
import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    Uuid,
    func,
    select,
)
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

if TYPE_CHECKING:
    from app.models.pipeline import Deal

from app.models.base import Base, TenantMixin, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.company import Company
from app.models.station import Station
from app.models.user import User


class LeadOutcome(enum.StrEnum):
    """Resultado da verificação de duplicidade."""

    # Cenário B: empresa não existia — cadastro criado e captação vai para o comercial.
    NEW_COMPANY = "nova_empresa"
    # Cenário A: empresa já cadastrada — captação guardada no histórico da empresa.
    EXISTING_COMPANY = "empresa_existente"


class LeadQualification(enum.StrEnum):
    """Tipo de indicação informado pelo posto."""

    QUALIFIED = "qualificada"
    NOT_QUALIFIED = "nao_qualificada"


class InterestLevel(enum.StrEnum):
    """Grau de interesse do cliente, na percepção de quem indicou."""

    LOW = "baixo"
    MEDIUM = "medio"
    HIGH = "alto"


class LeadDocumentCategory(enum.StrEnum):
    """Tipo do arquivo enviado na captação."""

    CONTRATO_SOCIAL = "contrato_social"  # contrato social ou última alteração contratual
    CRLV = "crlv"  # CRLV do cavalo em nome da empresa
    OTHER = "outro"


# Documentação esperada numa indicação : o contrato social e
# duas cópias do CRLV do cavalo. Não bloqueia o registro; o que faltar aparece como pendência.
EXPECTED_LEAD_DOCUMENTS: dict[LeadDocumentCategory, int] = {
    LeadDocumentCategory.CONTRATO_SOCIAL: 1,
    LeadDocumentCategory.CRLV: 2,
}


def missing_documents(categories: list[LeadDocumentCategory]) -> dict[str, int]:
    """Quantos arquivos faltam de cada categoria esperada (só as que faltam)."""
    missing: dict[str, int] = {}
    for category, expected in EXPECTED_LEAD_DOCUMENTS.items():
        have = sum(1 for c in categories if c == category)
        if have < expected:
            missing[category.value] = expected - have
    return missing


def _enum(cls: type[enum.StrEnum], name: str) -> Enum:
    return Enum(cls, name=name, values_callable=lambda e: [m.value for m in e])


class Lead(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    """Captação: registro de uma indicação feita em um posto.

    Independente da empresa (uma empresa tem várias captações) e da futura
    negociação. Guarda o que foi informado no momento (snapshot), sem alterar a
    ficha da empresa quando ela já existia.
    """

    __tablename__ = "leads"

    station_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("stations.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    created_by_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    outcome: Mapped[LeadOutcome] = mapped_column(
        Enum(LeadOutcome, name="lead_outcome", values_callable=lambda e: [m.value for m in e]),
        nullable=False,
        index=True,
    )
    # Origem do registro: "plataforma" agora; outros valores para futuras integrações.
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="plataforma")

    cnpj: Mapped[str] = mapped_column(String(14), nullable=False, index=True)
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    trade_name: Mapped[str | None] = mapped_column(String(200))
    contact_name: Mapped[str | None] = mapped_column(String(200))
    phone: Mapped[str | None] = mapped_column(String(30))
    email: Mapped[str | None] = mapped_column(String(254))
    notes: Mapped[str | None] = mapped_column(Text)

    # Formulário "Nova indicação de cliente" (v0.3). Opcionais no banco porque as captações
    # anteriores não tinham esses campos; a API exige o tipo de indicação nas novas.
    qualification: Mapped[LeadQualification | None] = mapped_column(
        _enum(LeadQualification, "lead_qualification"), index=True
    )
    secondary_phone: Mapped[str | None] = mapped_column(String(30))
    frequent_highway: Mapped[bool | None] = mapped_column(Boolean)
    interest_level: Mapped[InterestLevel | None] = mapped_column(
        _enum(InterestLevel, "interest_level")
    )
    # Funcionário responsável pela indicação (pode ser diferente de quem registrou, ex.: o
    # frentista que trouxe o cliente, registrado pelo gerente). Antigas: igual a created_by.
    referred_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )

    station: Mapped[Station] = relationship(lazy="raise")
    created_by: Mapped[User] = relationship(lazy="raise", foreign_keys=[created_by_id])
    referred_by: Mapped[User | None] = relationship(lazy="raise", foreign_keys=[referred_by_id])
    company: Mapped[Company] = relationship(lazy="raise")
    documents: Mapped[list["LeadDocument"]] = relationship(
        back_populates="lead", lazy="raise", order_by="LeadDocument.created_at"
    )
    # Card do funil comercial gerado por esta captação (situação visível para o posto).
    deal: Mapped["Deal | None"] = relationship("Deal", lazy="raise", uselist=False, viewonly=True)


class LeadDocument(UUIDPrimaryKeyMixin, TenantMixin, Base):
    __tablename__ = "lead_documents"

    lead_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("leads.id", ondelete="CASCADE"), nullable=False, index=True
    )
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    category: Mapped[LeadDocumentCategory] = mapped_column(
        _enum(LeadDocumentCategory, "lead_document_category"),
        nullable=False,
        default=LeadDocumentCategory.OTHER,
        server_default=LeadDocumentCategory.OTHER.value,
    )
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    lead: Mapped[Lead] = relationship(back_populates="documents", lazy="raise")


# Quantidade de documentos, carregada junto com a captação (para os cards do kanban).
Lead.documents_count = column_property(
    select(func.count(LeadDocument.id))
    .where(LeadDocument.lead_id == Lead.id)
    .correlate_except(LeadDocument)
    .scalar_subquery()
)

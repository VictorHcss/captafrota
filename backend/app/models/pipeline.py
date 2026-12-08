"""Funil comercial (caixa de entrada em kanban).

Cada organização (cliente do SaaS) tem seus próprios funis e etapas ("baias"),
configurados pelo administrador dela. Cada captação gera um card (Deal) que
percorre as etapas até ser ganho ou perdido.
"""

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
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
from app.models.company import Company
from app.models.lead import Lead
from app.models.user import User


def _enum(cls: type[enum.Enum], name: str) -> Enum:
    return Enum(cls, name=name, values_callable=lambda e: [m.value for m in e])


class StageCategory(enum.StrEnum):
    """O que a etapa significa para os indicadores."""

    OPEN = "aberta"  # em andamento
    WON = "ganha"  # convertida em cliente
    LOST = "perdida"  # não seguiu (já tem cadastro, desistiu, reprovada…)


class DealEventType(enum.StrEnum):
    CREATED = "criado"
    MOVED = "movido"
    ASSIGNED = "atribuido"
    NOTE = "observacao"


class Pipeline(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    __tablename__ = "pipelines"

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    # Funil que recebe as captações. Um por organização no MVP; vários no futuro.
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    stages: Mapped[list["PipelineStage"]] = relationship(
        back_populates="pipeline", lazy="raise", order_by="PipelineStage.position"
    )


class PipelineStage(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    __tablename__ = "pipeline_stages"
    __table_args__ = (UniqueConstraint("pipeline_id", "name", name="uq_pipeline_stages_name"),)

    pipeline_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("pipelines.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    color: Mapped[str] = mapped_column(String(7), nullable=False, default="#64748b")
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    category: Mapped[StageCategory] = mapped_column(
        _enum(StageCategory, "stage_category"), nullable=False, default=StageCategory.OPEN
    )
    # Etapa onde novos cards entram (exatamente uma por funil).
    is_entry: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    pipeline: Mapped[Pipeline] = relationship(back_populates="stages", lazy="raise")


class Deal(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    """Card do kanban: a negociação nascida de uma captação."""

    __tablename__ = "deals"

    pipeline_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("pipelines.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    stage_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("pipeline_stages.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    lead_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("leads.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    stage_entered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    # Preenchido ao entrar em etapa ganha/perdida; limpo se voltar para etapa aberta.
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    stage: Mapped[PipelineStage] = relationship(lazy="raise")
    lead: Mapped[Lead] = relationship(lazy="raise")
    company: Mapped[Company] = relationship(lazy="raise")
    assignee: Mapped[User | None] = relationship(lazy="raise")
    events: Mapped[list["DealEvent"]] = relationship(
        back_populates="deal", lazy="raise", order_by="DealEvent.created_at.desc()"
    )


class DealEvent(UUIDPrimaryKeyMixin, TenantMixin, Base):
    """Histórico do card: quem fez o quê e quando."""

    __tablename__ = "deal_events"

    deal_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    type: Mapped[DealEventType] = mapped_column(
        _enum(DealEventType, "deal_event_type"), nullable=False
    )
    # Nomes guardados como texto: o histórico continua legível se a etapa/usuário mudar.
    from_stage: Mapped[str | None] = mapped_column(String(60))
    to_stage: Mapped[str | None] = mapped_column(String(60))
    assignee_name: Mapped[str | None] = mapped_column(String(200))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    deal: Mapped[Deal] = relationship(back_populates="events", lazy="raise")
    actor: Mapped[User | None] = relationship(lazy="raise")


# Funil criado para toda organização nova (pode ser alterado pelo admin dela).
DEFAULT_STAGES: list[tuple[str, str, StageCategory, bool]] = [
    ("Novas captações", "#2563eb", StageCategory.OPEN, True),
    ("Em análise", "#f59e0b", StageCategory.OPEN, False),
    ("Em negociação", "#8b5cf6", StageCategory.OPEN, False),
    ("Convertida", "#16a34a", StageCategory.WON, False),
    ("Já tem cadastro", "#64748b", StageCategory.LOST, False),
    ("Empresa desistiu", "#dc2626", StageCategory.LOST, False),
]

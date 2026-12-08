from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin, UUIDPrimaryKeyMixin


class Company(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    """Cadastro central de empresas.

    Um cadastro único por CNPJ e organização. As captações (fase 5) e negociações
    (fase 7) serão entidades separadas apontando para cá. `created_at` é a data
    do primeiro registro.
    """

    __tablename__ = "companies"
    __table_args__ = (UniqueConstraint("organization_id", "cnpj", name="uq_companies_org_cnpj"),)

    # 14 caracteres, sem pontuação, maiúsculas (aceita CNPJ alfanumérico).
    cnpj: Mapped[str] = mapped_column(String(14), nullable=False)
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    trade_name: Mapped[str | None] = mapped_column(String(200))
    registration_status: Mapped[str | None] = mapped_column(String(40))

    contact_name: Mapped[str | None] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(254))
    phone: Mapped[str | None] = mapped_column(String(30))

    zip_code: Mapped[str | None] = mapped_column(String(8))
    street: Mapped[str | None] = mapped_column(String(200))
    number: Mapped[str | None] = mapped_column(String(20))
    complement: Mapped[str | None] = mapped_column(String(100))
    district: Mapped[str | None] = mapped_column(String(120))
    city: Mapped[str | None] = mapped_column(String(120))
    state: Mapped[str | None] = mapped_column(String(2))

    notes: Mapped[str | None] = mapped_column(Text)

    # Ficha comercial: respostas do formulário que o comercial usa, guardadas como
    # {campo: valor}. Os campos são definidos no frontend (lib/commercial-form.ts),
    # então mudar o formulário não exige migração de banco.
    commercial_form: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict, server_default="{}"
    )
    commercial_form_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

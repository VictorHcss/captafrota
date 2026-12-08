"""formulário de indicação (v0.3): tipo, interesse, rodovia, responsável, categoria de documento

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-30 14:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

qualification = sa.Enum("qualificada", "nao_qualificada", name="lead_qualification")
interest = sa.Enum("baixo", "medio", "alto", name="interest_level")
doc_category = sa.Enum("contrato_social", "crlv", "outro", name="lead_document_category")


def upgrade() -> None:
    bind = op.get_bind()
    # No PostgreSQL os tipos ENUM precisam existir antes das colunas.
    for enum_type in (qualification, interest, doc_category):
        enum_type.create(bind, checkfirst=True)

    op.add_column("leads", sa.Column("qualification", qualification, nullable=True))
    op.add_column("leads", sa.Column("secondary_phone", sa.String(length=30), nullable=True))
    op.add_column("leads", sa.Column("frequent_highway", sa.Boolean(), nullable=True))
    op.add_column("leads", sa.Column("interest_level", interest, nullable=True))
    op.add_column("leads", sa.Column("referred_by_id", sa.Uuid(), nullable=True))
    op.create_index(op.f("ix_leads_qualification"), "leads", ["qualification"])
    op.create_index(op.f("ix_leads_referred_by_id"), "leads", ["referred_by_id"])
    op.create_foreign_key(
        "fk_leads_referred_by_id_users",
        "leads",
        "users",
        ["referred_by_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    # Captações antigas: o responsável pela indicação é quem registrou.
    op.execute("UPDATE leads SET referred_by_id = created_by_id WHERE referred_by_id IS NULL")

    op.add_column(
        "lead_documents",
        sa.Column("category", doc_category, server_default="outro", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("lead_documents", "category")
    op.drop_constraint("fk_leads_referred_by_id_users", "leads", type_="foreignkey")
    op.drop_index(op.f("ix_leads_referred_by_id"), table_name="leads")
    op.drop_index(op.f("ix_leads_qualification"), table_name="leads")
    for column in (
        "referred_by_id",
        "interest_level",
        "frequent_highway",
        "secondary_phone",
        "qualification",
    ):
        op.drop_column("leads", column)
    bind = op.get_bind()
    for enum_type in (doc_category, interest, qualification):
        enum_type.drop(bind, checkfirst=True)

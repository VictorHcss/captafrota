"""ficha comercial das empresas

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-30 10:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "companies",
        sa.Column("commercial_form", sa.JSON(), server_default="{}", nullable=False),
    )
    op.add_column(
        "companies",
        sa.Column("commercial_form_updated_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("companies", "commercial_form_updated_at")
    op.drop_column("companies", "commercial_form")

"""perfil chefe de escritorio

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ADD VALUE não pode rodar dentro de transação em versões antigas do PostgreSQL.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'chefe_escritorio'")


def downgrade() -> None:
    # PostgreSQL não remove valores de enum: recria o tipo sem o valor.
    op.execute("UPDATE users SET role = 'chefe_pista' WHERE role = 'chefe_escritorio'")
    op.execute("ALTER TYPE user_role RENAME TO user_role_old")
    op.execute(
        "CREATE TYPE user_role AS ENUM "
        "('admin', 'gerente_comercial', 'vendedor', 'gerente_posto', 'chefe_pista', 'frentista')"
    )
    op.execute("ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::text::user_role")
    op.execute("DROP TYPE user_role_old")

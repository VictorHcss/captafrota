"""Provisionamento de organizações (clientes do SaaS).

Ponto único para criar um cliente novo: organização + administrador + funil
padrão. Hoje é usado pelo CLI; no SaaS será chamado pelo cadastro self-service
e pelo painel da plataforma.
"""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import Role
from app.core.security import hash_password
from app.models import Organization, User
from app.services.errors import BusinessRuleError, ConflictError
from app.services.pipeline import PipelineService

SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$")


def provision_organization(
    db: Session,
    *,
    name: str,
    slug: str,
    admin_email: str,
    admin_name: str,
    admin_password: str,
) -> tuple[Organization, User]:
    slug = slug.strip().lower()
    if not SLUG_RE.fullmatch(slug):
        raise BusinessRuleError("Identificador inválido: use letras minúsculas, números e hífen.")
    if len(admin_password) < 8:
        raise BusinessRuleError("A senha precisa ter pelo menos 8 caracteres.")
    if db.scalar(select(Organization).where(Organization.slug == slug)):
        raise ConflictError(f"A organização '{slug}' já existe.")
    email = admin_email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise ConflictError(f"O e-mail '{email}' já está em uso.")

    org = Organization(name=name.strip(), slug=slug)
    db.add(org)
    db.flush()
    admin = User(
        organization_id=org.id,
        email=email,
        full_name=admin_name.strip(),
        password_hash=hash_password(admin_password),
        role=Role.ADMIN,
    )
    db.add(admin)
    PipelineService(db).ensure_default(org.id)
    db.commit()
    return org, admin

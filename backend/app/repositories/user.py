import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import User


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_email(self, email: str) -> User | None:
        """Busca global (usada apenas no login, antes de existir contexto de organização)."""
        return self.db.scalar(select(User).where(User.email == email.lower()))

    def get(self, organization_id: uuid.UUID, user_id: uuid.UUID) -> User | None:
        return self.db.scalar(
            select(User).where(User.id == user_id, User.organization_id == organization_id)
        )

    def list(self, organization_id: uuid.UUID) -> list[User]:
        stmt = select(User).where(User.organization_id == organization_id).order_by(User.full_name)
        return list(self.db.scalars(stmt))

    def add(self, user: User) -> User:
        self.db.add(user)
        self.db.flush()
        return user

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.api.deps import DbSession, require_roles
from app.core.permissions import USER_MANAGER_ROLES
from app.models import User
from app.schemas.user import UserCreate, UserRead, UserUpdate
from app.services.user import UserService

router = APIRouter(prefix="/users", tags=["users"])

# Admin gerencia todos; gerente de posto, apenas a equipe do próprio posto (ver UserService).
UserManager = Annotated[User, Depends(require_roles(*USER_MANAGER_ROLES))]


@router.get("", response_model=list[UserRead])
def list_users(db: DbSession, current: UserManager) -> list[User]:
    return UserService(db).list(current)


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def create_user(data: UserCreate, db: DbSession, current: UserManager) -> User:
    return UserService(db).create(current, data)


@router.get("/{user_id}", response_model=UserRead)
def get_user(user_id: uuid.UUID, db: DbSession, current: UserManager) -> User:
    return UserService(db).get(current, user_id)


@router.patch("/{user_id}", response_model=UserRead)
def update_user(user_id: uuid.UUID, data: UserUpdate, db: DbSession, current: UserManager) -> User:
    return UserService(db).update(current, user_id, data)

import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.core.permissions import Role


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=8, max_length=128)
    role: Role
    station_id: uuid.UUID | None = None


class UserUpdate(BaseModel):
    """Atualização parcial: só os campos enviados são alterados.

    Para desvincular o posto, envie `"station_id": null` explicitamente.
    """

    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    role: Role | None = None
    station_id: uuid.UUID | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    email: EmailStr
    full_name: str
    role: Role
    station_id: uuid.UUID | None
    is_active: bool

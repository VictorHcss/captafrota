import uuid

from pydantic import BaseModel, ConfigDict, Field

UF_PATTERN = "^[A-Z]{2}$"


class StationCreate(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    name: str = Field(min_length=2, max_length=200)
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, pattern=UF_PATTERN)


class StationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, pattern=UF_PATTERN)
    is_active: bool | None = None


class StationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    code: str
    name: str
    city: str | None
    state: str | None
    is_active: bool

import re
import uuid
from datetime import datetime
from typing import Annotated, Any

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    computed_field,
    field_validator,
)

from app.core.cnpj import InvalidCNPJError, format_cnpj, parse_cnpj
from app.schemas.station import UF_PATTERN


def _cnpj(value: str) -> str:
    try:
        return parse_cnpj(value)
    except InvalidCNPJError as exc:
        raise ValueError(str(exc)) from exc


def _zip(value: str | None) -> str | None:
    if value is None:
        return None
    digits = re.sub(r"\D", "", value)
    if not digits:
        return None
    if len(digits) != 8:
        raise ValueError("CEP deve ter 8 dígitos.")
    return digits


def _blank_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


CNPJ = Annotated[str, AfterValidator(_cnpj)]
ZipCode = Annotated[str | None, AfterValidator(_zip)]
OptStr = Annotated[str | None, AfterValidator(_blank_to_none)]


class _CompanyFields(BaseModel):
    trade_name: OptStr = Field(default=None, max_length=200)
    registration_status: OptStr = Field(default=None, max_length=40)
    contact_name: OptStr = Field(default=None, max_length=200)
    email: EmailStr | None = None
    phone: OptStr = Field(default=None, max_length=30)
    zip_code: ZipCode = None
    street: OptStr = Field(default=None, max_length=200)
    number: OptStr = Field(default=None, max_length=20)
    complement: OptStr = Field(default=None, max_length=100)
    district: OptStr = Field(default=None, max_length=120)
    city: OptStr = Field(default=None, max_length=120)
    state: str | None = Field(default=None, pattern=UF_PATTERN)
    notes: OptStr = Field(default=None, max_length=5000)


class CompanyCreate(_CompanyFields):
    cnpj: CNPJ
    legal_name: str = Field(min_length=2, max_length=200)


class CompanyUpdate(_CompanyFields):
    """Atualização parcial. O CNPJ não é editável: é a identidade da empresa."""

    legal_name: str | None = Field(default=None, min_length=2, max_length=200)


class CompanyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    cnpj: str
    legal_name: str
    trade_name: str | None
    registration_status: str | None
    contact_name: str | None
    email: str | None
    phone: str | None
    zip_code: str | None
    street: str | None
    number: str | None
    complement: str | None
    district: str | None
    city: str | None
    state: str | None
    notes: str | None
    commercial_form: dict[str, Any]
    commercial_form_updated_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def cnpj_formatted(self) -> str:
        return format_cnpj(self.cnpj)


FORM_KEY = re.compile(r"^[a-z][a-z0-9_]{0,49}$")
FormValue = str | int | float | bool | None


class CommercialFormUpdate(BaseModel):
    """Respostas da ficha comercial. Substitui a ficha inteira (o formulário envia todos
    os campos). Os nomes dos campos vêm da definição do formulário no frontend."""

    values: dict[str, FormValue] = Field(max_length=100)

    @field_validator("values")
    @classmethod
    def _check(cls, values: dict[str, FormValue]) -> dict[str, FormValue]:
        clean: dict[str, FormValue] = {}
        for key, value in values.items():
            if not FORM_KEY.match(key):
                raise ValueError(f"Nome de campo inválido: {key!r}.")
            if isinstance(value, str):
                value = value.strip()
                if len(value) > 5000:
                    raise ValueError(f"O campo {key!r} passou de 5000 caracteres.")
                value = value or None
            clean[key] = value
        return clean


class CompanyPage(BaseModel):
    items: list[CompanyRead]
    total: int
    limit: int
    offset: int

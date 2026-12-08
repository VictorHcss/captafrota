import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, model_validator

from app.core.cnpj import format_cnpj
from app.models import (
    InterestLevel,
    LeadDocumentCategory,
    LeadOutcome,
    LeadQualification,
    missing_documents,
)
from app.schemas.company import CNPJ, OptStr


class LeadCreate(BaseModel):
    """Formulário "Nova indicação de cliente"."""

    # Identificação do cliente
    qualification: LeadQualification
    cnpj: CNPJ
    legal_name: str = Field(min_length=2, max_length=200)
    trade_name: OptStr = Field(default=None, max_length=200)
    contact_name: OptStr = Field(default=None, max_length=200)  # responsável pela frota
    # Contato
    phone: OptStr = Field(default=None, max_length=30)
    secondary_phone: OptStr = Field(default=None, max_length=30)
    email: EmailStr | None = None
    # Qualificação comercial
    frequent_highway: bool | None = None
    interest_level: InterestLevel | None = None
    notes: OptStr = Field(default=None, max_length=5000)
    # Origem: funcionário responsável (padrão: quem registra; supervisores escolhem da equipe).
    referred_by_id: uuid.UUID | None = None
    # Obrigatório só para perfis sem posto (admin/comercial). Perfis de posto usam o próprio.
    station_id: uuid.UUID | None = None


class StationRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    code: str
    name: str


class UserRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    full_name: str


class CompanyRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legal_name: str
    trade_name: str | None
    cnpj: str

    @computed_field
    @property
    def cnpj_formatted(self) -> str:
        return format_cnpj(self.cnpj)


class LeadDocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    category: LeadDocumentCategory
    original_name: str
    content_type: str
    size_bytes: int
    created_at: datetime


class DealStatus(BaseModel):
    """Situação da captação no comercial, visível também para o posto."""

    model_config = ConfigDict(from_attributes=True)
    deal_id: uuid.UUID
    stage_name: str
    stage_color: str
    stage_category: str
    assignee_name: str | None


class LeadRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    outcome: LeadOutcome
    source: str
    cnpj: str
    legal_name: str
    trade_name: str | None
    contact_name: str | None
    phone: str | None
    email: str | None
    notes: str | None
    qualification: LeadQualification | None
    secondary_phone: str | None
    frequent_highway: bool | None
    interest_level: InterestLevel | None
    created_at: datetime
    station: StationRef
    created_by: UserRef
    referred_by: UserRef | None
    company: CompanyRef
    # Situação no comercial (etapa do card e responsável), visível também para o posto.
    status: DealStatus | None = None

    @model_validator(mode="before")
    @classmethod
    def _status_from_deal(cls, data):
        deal = getattr(data, "deal", None) if not isinstance(data, dict) else None
        if deal is None:
            return data
        fields = {name: getattr(data, name) for name in cls.model_fields if name != "status"}
        if "documents" in cls.model_fields:
            fields["documents"] = data.documents
        fields["status"] = DealStatus(
            deal_id=deal.id,
            stage_name=deal.stage.name,
            stage_color=deal.stage.color,
            stage_category=deal.stage.category.value,
            assignee_name=deal.assignee.full_name if deal.assignee else None,
        )
        return fields

    @computed_field
    @property
    def cnpj_formatted(self) -> str:
        return format_cnpj(self.cnpj)


class LeadDetail(LeadRead):
    documents: list[LeadDocumentRead]

    @computed_field
    @property
    def missing_documents(self) -> dict[str, int]:
        """Documentos esperados que ainda faltam: {categoria: quantidade}."""
        return missing_documents([d.category for d in self.documents])


class LeadPage(BaseModel):
    items: list[LeadRead]
    total: int
    limit: int
    offset: int


class CnpjCheck(BaseModel):
    cnpj: str
    cnpj_formatted: str
    valid: bool
    exists: bool


class LeadStats(BaseModel):
    days: int
    total: int
    new_company: int
    existing_company: int

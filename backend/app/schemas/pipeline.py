import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field

from app.core.cnpj import format_cnpj
from app.models import (
    DealEventType,
    InterestLevel,
    LeadOutcome,
    LeadQualification,
    StageCategory,
    missing_documents,
)
from app.schemas.company import CompanyRead
from app.schemas.lead import LeadDocumentRead, StationRef, UserRef

HEX_COLOR = r"^#[0-9a-fA-F]{6}$"

# ---------- Etapas ----------


class StageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    color: str
    position: int
    category: StageCategory
    is_entry: bool


class PipelineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    is_default: bool
    stages: list[StageRead]


class StageCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    color: str = Field(default="#64748b", pattern=HEX_COLOR)
    category: StageCategory = StageCategory.OPEN


class StageUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=60)
    color: str | None = Field(default=None, pattern=HEX_COLOR)
    category: StageCategory | None = None
    # Só aceita `true`: a etapa de entrada muda ao marcar outra.
    is_entry: bool | None = None


class StageReorder(BaseModel):
    stage_ids: list[uuid.UUID] = Field(min_length=1)


# ---------- Cards ----------


class CompanyBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legal_name: str
    trade_name: str | None
    cnpj: str

    @computed_field
    @property
    def cnpj_formatted(self) -> str:
        return format_cnpj(self.cnpj)


class LeadBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    outcome: LeadOutcome
    qualification: LeadQualification | None
    interest_level: InterestLevel | None
    created_at: datetime
    station: StationRef
    created_by: UserRef
    referred_by: UserRef | None
    documents_count: int


class DealCard(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    stage_id: uuid.UUID
    created_at: datetime
    stage_entered_at: datetime
    closed_at: datetime | None
    company: CompanyBrief
    lead: LeadBrief
    assignee: UserRef | None


class BoardColumn(BaseModel):
    stage: StageRead
    total: int
    cards: list[DealCard]


class Board(BaseModel):
    pipeline_id: uuid.UUID
    pipeline_name: str
    columns: list[BoardColumn]


class LeadFull(BaseModel):
    """Dados da captação como foram informados no posto."""

    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    outcome: LeadOutcome
    created_at: datetime
    legal_name: str
    trade_name: str | None
    contact_name: str | None
    phone: str | None
    secondary_phone: str | None
    email: str | None
    notes: str | None
    qualification: LeadQualification | None
    frequent_highway: bool | None
    interest_level: InterestLevel | None
    station: StationRef
    created_by: UserRef
    referred_by: UserRef | None
    documents: list[LeadDocumentRead]

    @computed_field
    @property
    def missing_documents(self) -> dict[str, int]:
        return missing_documents([d.category for d in self.documents])


class DealEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    type: DealEventType
    actor: UserRef | None
    from_stage: str | None
    to_stage: str | None
    assignee_name: str | None
    note: str | None
    created_at: datetime


class DealDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    pipeline_id: uuid.UUID
    stage: StageRead
    created_at: datetime
    stage_entered_at: datetime
    closed_at: datetime | None
    assignee: UserRef | None
    company: CompanyRead
    lead: LeadFull
    events: list[DealEventRead]
    # Outras captações da mesma empresa (indicações repetidas).
    company_leads_count: int


class DealMove(BaseModel):
    stage_id: uuid.UUID
    note: str | None = Field(default=None, max_length=2000)


class DealAssign(BaseModel):
    assignee_id: uuid.UUID | None


class DealNote(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


class Assignable(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    full_name: str
    role: str

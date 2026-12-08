import uuid
from datetime import date, datetime

from pydantic import BaseModel


class Period(BaseModel):
    days: int
    start: datetime
    end: datetime


class LeadTotals(BaseModel):
    total: int
    new_company: int
    existing_company: int
    previous_total: int  # mesmo intervalo imediatamente anterior (tendência)


class DayPoint(BaseModel):
    date: date
    total: int
    new_company: int


class StationRow(BaseModel):
    station_id: uuid.UUID
    code: str
    name: str
    total: int
    new_company: int
    won: int


class CreatorRow(BaseModel):
    user_id: uuid.UUID
    name: str
    role: str
    station_code: str | None
    total: int
    won: int


class StageCount(BaseModel):
    stage_id: uuid.UUID
    name: str
    color: str
    category: str
    count: int


class Funnel(BaseModel):
    open: int
    won: int
    lost: int
    conversion_rate: float | None  # ganhas / (ganhas + perdidas)
    stages: list[StageCount]


class SellerRow(BaseModel):
    user_id: uuid.UUID
    name: str
    assigned: int
    open: int
    won: int
    lost: int
    conversion_rate: float | None


class Timing(BaseModel):
    # Da chegada do card até a primeira ação do comercial (mover, assumir, comentar).
    avg_hours_to_first_action: float | None
    # Da chegada até ganhar/perder.
    avg_days_to_close: float | None
    waiting_without_action: int  # cards em aberto sem nenhuma ação ainda


class Analytics(BaseModel):
    scope: str  # "organizacao" | "posto"
    station_id: uuid.UUID | None
    period: Period
    leads: LeadTotals
    series: list[DayPoint]
    by_station: list[StationRow]
    by_creator: list[CreatorRow]
    funnel: Funnel
    sellers: list[SellerRow]
    timing: Timing

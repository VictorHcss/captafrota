import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession, require_roles
from app.core.permissions import MANAGEMENT_ROLES, STATION_SUPERVISOR_ROLES, Role
from app.models import Station, User
from app.schemas.station import StationCreate, StationRead, StationUpdate
from app.services.station import StationService

router = APIRouter(prefix="/stations", tags=["stations"])

Manager = Annotated[User, Depends(require_roles(*MANAGEMENT_ROLES))]


class TeamMember(BaseModel):
    """Dados mínimos da equipe (sem e-mail): o suficiente para acompanhar desempenho."""

    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    full_name: str
    role: Role
    is_active: bool


Supervisor = Annotated[User, Depends(require_roles(*STATION_SUPERVISOR_ROLES))]


@router.get("/team", response_model=list[TeamMember])
def my_station_team(db: DbSession, current: Supervisor) -> list[User]:
    """Equipe ativa do posto do supervisor logado (gerente, chefe de escritório, chefe de pista)."""
    return list(
        db.scalars(
            select(User)
            .where(
                User.organization_id == current.organization_id,
                User.station_id == current.station_id,
                User.is_active.is_(True),
            )
            .order_by(User.full_name)
        )
    )


@router.get("", response_model=list[StationRead])
def list_stations(db: DbSession, current: CurrentUser) -> list[Station]:
    return StationService(db).list(current.organization_id)


@router.post("", response_model=StationRead, status_code=status.HTTP_201_CREATED)
def create_station(data: StationCreate, db: DbSession, current: Manager) -> Station:
    return StationService(db).create(current.organization_id, data)


@router.get("/{station_id}", response_model=StationRead)
def get_station(station_id: uuid.UUID, db: DbSession, current: CurrentUser) -> Station:
    return StationService(db).get(current.organization_id, station_id)


@router.patch("/{station_id}", response_model=StationRead)
def update_station(
    station_id: uuid.UUID, data: StationUpdate, db: DbSession, current: Manager
) -> Station:
    return StationService(db).update(current.organization_id, station_id, data)

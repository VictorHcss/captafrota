import uuid

from sqlalchemy.orm import Session

from app.models import Station
from app.repositories.station import StationRepository
from app.schemas.station import StationCreate, StationUpdate
from app.services.errors import ConflictError, NotFoundError


class StationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.stations = StationRepository(db)

    def list(self, organization_id: uuid.UUID) -> list[Station]:
        return self.stations.list(organization_id)

    def get(self, organization_id: uuid.UUID, station_id: uuid.UUID) -> Station:
        station = self.stations.get(organization_id, station_id)
        if station is None:
            raise NotFoundError("Posto não encontrado.")
        return station

    def create(self, organization_id: uuid.UUID, data: StationCreate) -> Station:
        code = data.code.strip().upper()
        if self.stations.get_by_code(organization_id, code) is not None:
            raise ConflictError("Já existe um posto com este código.")
        station = self.stations.add(
            Station(
                organization_id=organization_id,
                code=code,
                name=data.name.strip(),
                city=data.city,
                state=data.state,
            )
        )
        self.db.commit()
        return station

    def update(
        self, organization_id: uuid.UUID, station_id: uuid.UUID, data: StationUpdate
    ) -> Station:
        # O código não é editável: ele identifica o posto em relatórios e integrações.
        station = self.get(organization_id, station_id)
        fields = data.model_fields_set
        if "name" in fields and data.name is not None:
            station.name = data.name.strip()
        if "city" in fields:
            station.city = data.city
        if "state" in fields:
            station.state = data.state
        if "is_active" in fields and data.is_active is not None:
            station.is_active = data.is_active
        self.db.commit()
        return station

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Station


class StationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, organization_id: uuid.UUID, station_id: uuid.UUID) -> Station | None:
        return self.db.scalar(
            select(Station).where(
                Station.id == station_id, Station.organization_id == organization_id
            )
        )

    def get_by_code(self, organization_id: uuid.UUID, code: str) -> Station | None:
        return self.db.scalar(
            select(Station).where(Station.code == code, Station.organization_id == organization_id)
        )

    def list(self, organization_id: uuid.UUID) -> list[Station]:
        stmt = (
            select(Station).where(Station.organization_id == organization_id).order_by(Station.code)
        )
        return list(self.db.scalars(stmt))

    def add(self, station: Station) -> Station:
        self.db.add(station)
        self.db.flush()
        return station

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import DbSession, require_roles
from app.core.permissions import ANALYTICS_ROLES, STATION_SUPERVISOR_ROLES
from app.models import User
from app.schemas.analytics import Analytics
from app.services.analytics import AnalyticsService

router = APIRouter(prefix="/analytics", tags=["analytics"])

# Gerência comercial/admin: rede toda. Supervisores do posto: só o próprio posto, sem vendedores.
Viewer = Annotated[User, Depends(require_roles(*ANALYTICS_ROLES, *STATION_SUPERVISOR_ROLES))]


@router.get("", response_model=Analytics)
def get_analytics(
    db: DbSession,
    user: Viewer,
    days: Annotated[int, Query(ge=1, le=366)] = 30,
    station_id: uuid.UUID | None = None,
) -> Analytics:
    return AnalyticsService(db).compute(user, days, station_id)

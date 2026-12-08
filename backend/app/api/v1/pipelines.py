import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import DbSession, require_roles
from app.core.permissions import COMMERCIAL_ROLES, MANAGEMENT_ROLES
from app.models import Deal, Pipeline, User
from app.schemas.pipeline import (
    Assignable,
    Board,
    BoardColumn,
    DealAssign,
    DealCard,
    DealDetail,
    DealMove,
    DealNote,
    PipelineRead,
    StageCreate,
    StageRead,
    StageReorder,
    StageUpdate,
)
from app.services.pipeline import DealService, PipelineService

router = APIRouter(tags=["comercial"])

Commercial = Annotated[User, Depends(require_roles(*COMMERCIAL_ROLES))]
Manager = Annotated[User, Depends(require_roles(*MANAGEMENT_ROLES))]


# ---------- Funis e etapas ----------


@router.get("/pipelines", response_model=list[PipelineRead])
def list_pipelines(db: DbSession, user: Commercial) -> list[Pipeline]:
    return PipelineService(db).list_pipelines(user.organization_id)


@router.post("/pipelines/{pipeline_id}/stages", response_model=PipelineRead, status_code=201)
def create_stage(
    pipeline_id: uuid.UUID, data: StageCreate, db: DbSession, user: Manager
) -> Pipeline:
    return PipelineService(db).create_stage(user.organization_id, pipeline_id, data)


@router.put("/pipelines/{pipeline_id}/stages/order", response_model=PipelineRead)
def reorder_stages(
    pipeline_id: uuid.UUID, data: StageReorder, db: DbSession, user: Manager
) -> Pipeline:
    return PipelineService(db).reorder(user.organization_id, pipeline_id, data.stage_ids)


@router.patch("/stages/{stage_id}", response_model=PipelineRead)
def update_stage(stage_id: uuid.UUID, data: StageUpdate, db: DbSession, user: Manager) -> Pipeline:
    return PipelineService(db).update_stage(user.organization_id, stage_id, data)


@router.delete("/stages/{stage_id}", response_model=PipelineRead)
def delete_stage(stage_id: uuid.UUID, db: DbSession, user: Manager) -> Pipeline:
    return PipelineService(db).delete_stage(user.organization_id, stage_id)


# ---------- Quadro e cards ----------


@router.get("/board", response_model=Board)
def get_board(
    db: DbSession,
    user: Commercial,
    pipeline_id: uuid.UUID | None = None,
    assignee: Annotated[str | None, Query(max_length=40)] = None,
    station_id: uuid.UUID | None = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
) -> Board:
    pipeline, columns = DealService(db).board(
        user, pipeline_id, assignee=assignee, station_id=station_id, query=q
    )
    return Board(
        pipeline_id=pipeline.id,
        pipeline_name=pipeline.name,
        columns=[
            BoardColumn(
                stage=StageRead.model_validate(stage),
                total=total,
                cards=[DealCard.model_validate(c) for c in cards],
            )
            for stage, total, cards in columns
        ],
    )


@router.get("/deals/assignable-users", response_model=list[Assignable])
def assignable_users(db: DbSession, user: Commercial) -> list[User]:
    return DealService(db).assignable_users(user)


def _detail(service: DealService, deal: Deal) -> DealDetail:
    detail = DealDetail.model_validate(
        {
            **{k: getattr(deal, k) for k in DealDetail.model_fields if k != "company_leads_count"},
            "company_leads_count": service.company_leads_count(deal.company_id),
        }
    )
    return detail


@router.get("/deals/{deal_id}", response_model=DealDetail)
def get_deal(deal_id: uuid.UUID, db: DbSession, user: Commercial) -> DealDetail:
    service = DealService(db)
    return _detail(service, service.get(user, deal_id))


@router.post("/deals/{deal_id}/move", response_model=DealDetail)
def move_deal(deal_id: uuid.UUID, data: DealMove, db: DbSession, user: Commercial) -> DealDetail:
    service = DealService(db)
    return _detail(service, service.move(user, deal_id, data.stage_id, data.note))


@router.post("/deals/{deal_id}/assign", response_model=DealDetail)
def assign_deal(
    deal_id: uuid.UUID, data: DealAssign, db: DbSession, user: Commercial
) -> DealDetail:
    service = DealService(db)
    return _detail(service, service.assign(user, deal_id, data.assignee_id))


@router.post("/deals/{deal_id}/notes", response_model=DealDetail)
def add_note(deal_id: uuid.UUID, data: DealNote, db: DbSession, user: Commercial) -> DealDetail:
    service = DealService(db)
    return _detail(service, service.add_note(user, deal_id, data.text))

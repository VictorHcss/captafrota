import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import CurrentUser, DbSession, read_upload
from app.integrations.storage import FileStorage, get_storage
from app.models import Lead, LeadDocument, LeadDocumentCategory, LeadOutcome
from app.schemas.lead import (
    CnpjCheck,
    LeadCreate,
    LeadDetail,
    LeadDocumentRead,
    LeadPage,
    LeadRead,
    LeadStats,
)
from app.services.lead import LeadService

router = APIRouter(prefix="/leads", tags=["leads"])

Storage = Annotated[FileStorage, Depends(get_storage)]


@router.get("/check-cnpj", response_model=CnpjCheck)
def check_cnpj(
    cnpj: Annotated[str, Query(min_length=1, max_length=20)], db: DbSession, user: CurrentUser
) -> CnpjCheck:
    return LeadService(db).check_cnpj(user, cnpj)


@router.get("/stats", response_model=LeadStats)
def lead_stats(
    db: DbSession, user: CurrentUser, days: Annotated[int, Query(ge=1, le=366)] = 30
) -> LeadStats:
    return LeadService(db).stats(user, days)


@router.get("", response_model=LeadPage)
def search_leads(
    db: DbSession,
    user: CurrentUser,
    outcome: LeadOutcome | None = None,
    station_id: uuid.UUID | None = None,
    company_id: uuid.UUID | None = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> LeadPage:
    items, total = LeadService(db).search(
        user,
        outcome=outcome,
        station_id=station_id,
        company_id=company_id,
        query=q,
        limit=limit,
        offset=offset,
    )
    return LeadPage(
        items=[LeadRead.model_validate(i) for i in items], total=total, limit=limit, offset=offset
    )


@router.post("", response_model=LeadDetail, status_code=status.HTTP_201_CREATED)
def create_lead(data: LeadCreate, db: DbSession, user: CurrentUser) -> Lead:
    return LeadService(db).create(user, data)


@router.get("/{lead_id}", response_model=LeadDetail)
def get_lead(lead_id: uuid.UUID, db: DbSession, user: CurrentUser) -> LeadDetail:
    return LeadDetail.model_validate(LeadService(db).get(user, lead_id, with_documents=True))


@router.post(
    "/{lead_id}/documents",
    response_model=LeadDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    lead_id: uuid.UUID,
    file: Annotated[UploadFile, File()],
    db: DbSession,
    user: CurrentUser,
    storage: Storage,
    category: Annotated[LeadDocumentCategory, Form()] = LeadDocumentCategory.OTHER,
) -> LeadDocument:
    data = await read_upload(file)
    return LeadService(db, storage).add_document(user, lead_id, file.filename, data, category)


@router.get("/{lead_id}/documents/{document_id}")
def download_document(
    lead_id: uuid.UUID,
    document_id: uuid.UUID,
    db: DbSession,
    user: CurrentUser,
    storage: Storage,
) -> FileResponse:
    document, path = LeadService(db, storage).get_document(user, lead_id, document_id)
    return FileResponse(
        path,
        media_type=document.content_type,
        filename=document.original_name,
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"},
    )

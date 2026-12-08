import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import DbSession, read_upload, require_roles
from app.core.permissions import COMMERCIAL_ROLES, COMPANY_MANAGER_ROLES
from app.integrations.storage import FileStorage, get_storage
from app.models import Company, CompanyDocument, DocumentCategory, User
from app.schemas.company import (
    CommercialFormUpdate,
    CompanyCreate,
    CompanyPage,
    CompanyRead,
    CompanyUpdate,
)
from app.schemas.company_document import CompanyDocumentRead, CompanyDocuments, DocumentUpdate
from app.services.company import CompanyService
from app.services.company_document import CompanyDocumentService

router = APIRouter(prefix="/companies", tags=["companies"])

# Dados de empresas incluem contatos (LGPD): acesso restrito à área comercial.
Commercial = Annotated[User, Depends(require_roles(*COMMERCIAL_ROLES))]


@router.get("", response_model=CompanyPage)
def search_companies(
    db: DbSession,
    current: Commercial,
    q: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> CompanyPage:
    items, total = CompanyService(db).search(current.organization_id, q, limit, offset)
    return CompanyPage(
        items=[CompanyRead.model_validate(c) for c in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/lookup", response_model=CompanyRead)
def lookup_by_cnpj(
    cnpj: Annotated[str, Query(min_length=14, max_length=20)], db: DbSession, current: Commercial
) -> Company:
    return CompanyService(db).find_by_cnpj(current.organization_id, cnpj)


@router.get("/{company_id}", response_model=CompanyRead)
def get_company(company_id: uuid.UUID, db: DbSession, current: Commercial) -> Company:
    return CompanyService(db).get(current.organization_id, company_id)


@router.post("", response_model=CompanyRead, status_code=status.HTTP_201_CREATED)
def create_company(data: CompanyCreate, db: DbSession, current: Commercial) -> Company:
    return CompanyService(db).create(current.organization_id, data)


@router.patch("/{company_id}", response_model=CompanyRead)
def update_company(
    company_id: uuid.UUID, data: CompanyUpdate, db: DbSession, current: Commercial
) -> Company:
    return CompanyService(db).update(current.organization_id, company_id, data)


@router.put("/{company_id}/commercial-form", response_model=CompanyRead)
def save_commercial_form(
    company_id: uuid.UUID, data: CommercialFormUpdate, db: DbSession, current: Commercial
) -> Company:
    """Grava a ficha comercial da empresa (formulário usado pelo comercial)."""
    return CompanyService(db).save_commercial_form(current.organization_id, company_id, data)


# ---------- Exclusão (gestão comercial) ----------

Manager = Annotated[User, Depends(require_roles(*COMPANY_MANAGER_ROLES))]
Storage = Annotated[FileStorage, Depends(get_storage)]


@router.delete("/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_company(
    company_id: uuid.UUID, db: DbSession, current: Manager, storage: Storage
) -> Response:
    CompanyService(db).delete(current.organization_id, company_id, storage)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- Documentos da empresa ----------


def _docs(db: DbSession, storage: FileStorage | None = None) -> CompanyDocumentService:
    return CompanyDocumentService(db, storage)


@router.get("/{company_id}/documents", response_model=CompanyDocuments)
def list_documents(
    company_id: uuid.UUID,
    db: DbSession,
    current: Commercial,
    include_archived: bool = False,
) -> CompanyDocuments:
    documents, from_leads = _docs(db).list(current, company_id, include_archived=include_archived)
    return CompanyDocuments(
        documents=[CompanyDocumentRead.model_validate(d) for d in documents],
        from_leads=from_leads,
    )


@router.post(
    "/{company_id}/documents",
    response_model=CompanyDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    company_id: uuid.UUID,
    db: DbSession,
    current: Commercial,
    storage: Storage,
    file: Annotated[UploadFile, File()],
    category: Annotated[DocumentCategory, Form()],
    title: Annotated[str | None, Form(max_length=200)] = None,
) -> CompanyDocument:
    data = await read_upload(file)
    return _docs(db, storage).create(
        current, company_id, category=category, title=title, filename=file.filename, data=data
    )


@router.post(
    "/{company_id}/documents/{document_id}/versions",
    response_model=CompanyDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def replace_document(
    company_id: uuid.UUID,
    document_id: uuid.UUID,
    db: DbSession,
    current: Commercial,
    storage: Storage,
    file: Annotated[UploadFile, File()],
    note: Annotated[str | None, Form(max_length=500)] = None,
) -> CompanyDocument:
    data = await read_upload(file)
    return _docs(db, storage).replace(
        current, company_id, document_id, filename=file.filename, data=data, note=note
    )


@router.patch("/{company_id}/documents/{document_id}", response_model=CompanyDocumentRead)
def update_document(
    company_id: uuid.UUID,
    document_id: uuid.UUID,
    data: DocumentUpdate,
    db: DbSession,
    current: Commercial,
) -> CompanyDocument:
    return _docs(db).update(
        current, company_id, document_id, title=data.title, category=data.category
    )


@router.post("/{company_id}/documents/{document_id}/archive", response_model=CompanyDocumentRead)
def archive_document(
    company_id: uuid.UUID, document_id: uuid.UUID, db: DbSession, current: Manager
) -> CompanyDocument:
    return _docs(db).set_archived(current, company_id, document_id, True)


@router.post("/{company_id}/documents/{document_id}/restore", response_model=CompanyDocumentRead)
def restore_document(
    company_id: uuid.UUID, document_id: uuid.UUID, db: DbSession, current: Manager
) -> CompanyDocument:
    return _docs(db).set_archived(current, company_id, document_id, False)


@router.get("/{company_id}/documents/{document_id}/versions/{version_id}/download")
def download_document_version(
    company_id: uuid.UUID,
    document_id: uuid.UUID,
    version_id: uuid.UUID,
    db: DbSession,
    current: Commercial,
    storage: Storage,
) -> FileResponse:
    version, path = _docs(db, storage).version_file(current, company_id, document_id, version_id)
    return FileResponse(
        path,
        media_type=version.content_type,
        filename=version.original_name,
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"},
    )

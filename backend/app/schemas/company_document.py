import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models import DocumentCategory
from app.schemas.lead import UserRef

CATEGORY_LABELS: dict[DocumentCategory, str] = {
    DocumentCategory.CARTAO_CNPJ: "Cartão CNPJ",
    DocumentCategory.CONTRATO_SOCIAL: "Contrato social",
    DocumentCategory.DOCUMENTO_SOCIOS: "Documentos dos sócios",
    DocumentCategory.COMPROVANTE_ENDERECO: "Comprovante de endereço",
    DocumentCategory.CADASTRO_CREDITO: "Cadastro / análise de crédito",
    DocumentCategory.CONTRATO_COMERCIAL: "Contrato comercial",
    DocumentCategory.OUTROS: "Outros",
}


class DocumentVersionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    version: int
    original_name: str
    content_type: str
    size_bytes: int
    note: str | None
    uploaded_by: UserRef
    created_at: datetime


class CompanyDocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    company_id: uuid.UUID
    category: DocumentCategory
    title: str
    created_by: UserRef
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None
    # Mais recente primeiro; versions[0] é a versão atual.
    versions: list[DocumentVersionRead]


class LeadDocumentRef(BaseModel):
    """Documento enviado junto com uma captação desta empresa (somente leitura aqui)."""

    id: uuid.UUID
    lead_id: uuid.UUID
    original_name: str
    content_type: str
    size_bytes: int
    created_at: datetime
    uploaded_by: str
    station_code: str


class CompanyDocuments(BaseModel):
    documents: list[CompanyDocumentRead]
    from_leads: list[LeadDocumentRef]
    categories: dict[str, str] = Field(
        default_factory=lambda: {k.value: v for k, v in CATEGORY_LABELS.items()}
    )


class DocumentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    category: DocumentCategory | None = None

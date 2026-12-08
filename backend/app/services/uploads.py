"""Validação de arquivos enviados — usada por captações e por documentos de empresas.

Regras (iguais para todo upload do sistema):
- não pode ser vazio nem passar de CF_MAX_UPLOAD_MB;
- o tipo é detectado pelo CONTEÚDO (assinatura dos primeiros bytes), não pelo nome;
  só PDF, JPG, PNG e WEBP são aceitos;
- o nome original é guardado apenas para exibição/download, sem caminho
  ("../../x.pdf" vira "x.pdf"); no disco o arquivo recebe um nome gerado pelo servidor.
"""

from dataclasses import dataclass
from pathlib import PurePath

from app.core.config import get_settings
from app.core.files import ALLOWED_DESCRIPTION, FileKind, detect_file_kind
from app.services.errors import BusinessRuleError


@dataclass(frozen=True)
class ValidatedUpload:
    data: bytes
    kind: FileKind
    display_name: str

    @property
    def size(self) -> int:
        return len(self.data)


def safe_display_name(filename: str | None, default: str = "documento") -> str:
    # PurePath trata "/" e "\" como separadores no Windows; normaliza para os dois.
    name = PurePath((filename or "").replace("\\", "/")).name.strip()
    return name[:200] or default


def validate_upload(data: bytes, filename: str | None) -> ValidatedUpload:
    max_mb = get_settings().max_upload_mb
    if not data:
        raise BusinessRuleError("O arquivo está vazio.")
    if len(data) > max_mb * 1024 * 1024:
        raise BusinessRuleError(f"Arquivo maior que {max_mb} MB.")
    kind = detect_file_kind(data)
    if kind is None:
        raise BusinessRuleError(f"Formato não aceito. Envie {ALLOWED_DESCRIPTION}.")
    return ValidatedUpload(data=data, kind=kind, display_name=safe_display_name(filename))

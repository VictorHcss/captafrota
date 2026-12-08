"""Identificação do tipo real de arquivos enviados.

O tipo é detectado pelos primeiros bytes (assinatura), não pelo nome nem pelo
Content-Type informado pelo cliente, que podem ser forjados.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class FileKind:
    content_type: str
    extension: str


def detect_file_kind(data: bytes) -> FileKind | None:
    if data.startswith(b"%PDF-"):
        return FileKind("application/pdf", ".pdf")
    if data.startswith(b"\xff\xd8\xff"):
        return FileKind("image/jpeg", ".jpg")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return FileKind("image/png", ".png")
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return FileKind("image/webp", ".webp")
    return None


ALLOWED_DESCRIPTION = "PDF, JPG, PNG ou WEBP"

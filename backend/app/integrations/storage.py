"""Armazenamento de arquivos.

O MVP grava em disco local. A interface é pequena de propósito para trocar por
um storage de objetos (S3, GCS, Azure Blob) sem mexer nas regras de negócio.
"""

import uuid
from pathlib import Path
from typing import Protocol

from app.core.config import get_settings


class FileStorage(Protocol):
    def save(self, organization_id: uuid.UUID, data: bytes, extension: str) -> str: ...
    def path_for(self, key: str) -> Path: ...
    def delete(self, key: str) -> None: ...


class LocalFileStorage:
    def __init__(self, base_dir: str | Path) -> None:
        self.base = Path(base_dir).resolve()

    def save(self, organization_id: uuid.UUID, data: bytes, extension: str) -> str:
        # A chave é gerada pelo servidor: o nome enviado pelo usuário nunca vira caminho.
        key = f"{organization_id}/{uuid.uuid4().hex}{extension}"
        path = self.path_for(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return key

    def path_for(self, key: str) -> Path:
        path = (self.base / key).resolve()
        if not path.is_relative_to(self.base):
            raise ValueError("Chave de arquivo inválida.")
        return path

    def delete(self, key: str) -> None:
        self.path_for(key).unlink(missing_ok=True)


def get_storage() -> FileStorage:
    return LocalFileStorage(get_settings().upload_dir)

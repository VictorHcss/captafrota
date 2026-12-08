from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="CF_", extra="ignore")

    app_name: str = "CaptaFrota API"
    environment: str = "development"

    database_url: str = "postgresql+psycopg://captafrota:captafrota@localhost:5432/captafrota"

    # Valor padrão só para desenvolvimento local; em produção defina CF_JWT_SECRET.
    jwt_secret: str = Field(default="dev-only-insecure-secret-change-me-now", min_length=32)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 8

    cors_origins: list[str] = ["http://localhost:3000"]

    # Documentos das captações (armazenamento local no MVP; trocar por S3/GCS depois).
    # Padrão: backend/uploads (independe do diretório de onde o servidor é iniciado).
    upload_dir: str = str(Path(__file__).resolve().parents[2] / "uploads")
    max_upload_mb: int = 10
    max_documents_per_lead: int = 10


@lru_cache
def get_settings() -> Settings:
    return Settings()

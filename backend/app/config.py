from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import Field, HttpUrl, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(hide_input_in_errors=True)

    app_env: Literal["development", "test", "production"]
    database_url: SecretStr
    app_base_url: HttpUrl = HttpUrl("http://localhost:3000")
    session_ttl_hours: int = Field(default=12, ge=1, le=168)
    session_cookie_secure: bool = False
    public_token_ttl_days: int = Field(default=30, ge=1, le=365)
    storage_backend: Literal["local", "s3"] = "local"
    local_storage_path: Path = Path("/app/data/uploads")
    s3_endpoint_url: HttpUrl | None = None
    s3_region: str = Field(default="auto", min_length=1)
    s3_bucket: str | None = Field(default=None, pattern=r"^[a-z0-9][a-z0-9.\-]{1,61}[a-z0-9]$")
    s3_access_key_id: SecretStr | None = None
    s3_secret_access_key: SecretStr | None = None
    max_upload_bytes: int = Field(default=10 * 1024 * 1024, gt=0)
    max_attachments_per_order: int = Field(default=20, gt=0)

    @model_validator(mode="after")
    def validate_origin(self) -> Self:
        url = self.app_base_url
        if (
            url.username
            or url.password
            or url.path != "/"
            or url.query is not None
            or url.fragment is not None
        ):
            raise ValueError("APP_BASE_URL deve conter apenas a origem HTTP ou HTTPS.")
        if self.app_env == "production" and url.scheme != "https":
            raise ValueError("APP_BASE_URL deve usar HTTPS em produção.")
        return self

    @model_validator(mode="after")
    def validate_storage(self) -> Self:
        if self.storage_backend == "local":
            if self.app_env == "production" or not self.local_storage_path.is_absolute():
                raise ValueError(
                    "Configure S3 em produção e use um caminho absoluto no modo local."
                )
            return self
        endpoint = self.s3_endpoint_url
        if (
            not endpoint
            or endpoint.username
            or endpoint.password
            or endpoint.path != "/"
            or endpoint.query is not None
            or endpoint.fragment is not None
            or (self.app_env == "production" and endpoint.scheme != "https")
            or not self.s3_bucket
            or not self.s3_access_key_id
            or not self.s3_secret_access_key
        ):
            raise ValueError("Confira o endpoint, o bucket e as credenciais do armazenamento S3.")
        return self

    @property
    def trusted_origin(self) -> str:
        return str(self.app_base_url).rstrip("/")

    @property
    def secure_cookie(self) -> bool:
        return self.session_cookie_secure or self.app_base_url.scheme == "https"


@lru_cache
def get_settings() -> Settings:
    return Settings()

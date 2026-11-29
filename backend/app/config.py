from functools import lru_cache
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

    @property
    def trusted_origin(self) -> str:
        return str(self.app_base_url).rstrip("/")

    @property
    def secure_cookie(self) -> bool:
        return self.session_cookie_secure or self.app_base_url.scheme == "https"


@lru_cache
def get_settings() -> Settings:
    return Settings()

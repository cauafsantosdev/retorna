from secrets import token_urlsafe

import pytest
from pydantic import ValidationError

from app.auth.security import LoginLimiter, check_password, csrf_token, hash_password
from app.config import Settings


def test_password_and_csrf_material() -> None:
    password = token_urlsafe(24)
    digest = hash_password(password)
    assert digest.startswith("$argon2id$")
    assert check_password(password, digest)
    assert not check_password(password, None)
    assert not check_password(token_urlsafe(24), digest)
    session = token_urlsafe(32)
    assert csrf_token(session) == csrf_token(session)
    assert csrf_token(session) != csrf_token(token_urlsafe(32))


def test_limiter_uses_an_account_and_a_shared_limit() -> None:
    limiter = LoginLimiter()
    for _ in range(limiter.account_limit):
        assert limiter.admit("account")
    assert not limiter.admit("account")
    for index in range(limiter.total_limit - limiter.account_limit):
        assert limiter.admit(str(index))
    assert not limiter.admit("new-account")


def test_production_requires_https_and_secure_cookie(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("STORAGE_BACKEND", "s3")
    monkeypatch.setenv("S3_ENDPOINT_URL", "https://r2.example.com")
    monkeypatch.setenv("S3_BUCKET", "retorna-teste")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "ficticio")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "ficticio")
    monkeypatch.setenv("APP_BASE_URL", "http://oficina.example.com")
    with pytest.raises(ValidationError):
        Settings()
    monkeypatch.setenv("APP_BASE_URL", "https://oficina.example.com")
    assert Settings().secure_cookie
    monkeypatch.setenv("APP_BASE_URL", "https://oficina.example.com/caminho")
    with pytest.raises(ValidationError):
        Settings()

from collections import Counter
from hashlib import sha256
from threading import Lock
from time import monotonic
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth.security import TOKEN_PATTERN
from app.errors import AppError

PRIVATE_HEADERS = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
}
bearer = HTTPBearer(auto_error=False, description="Credencial de acompanhamento da OS.")


def unavailable() -> AppError:
    return AppError(404, "portal_unavailable", "Link de acompanhamento indisponível.")


def token_digest(token: str) -> str:
    return sha256(token.encode("ascii")).hexdigest()


class RateLimit:
    """Keep a bounded per-process quota by credential and across all requests."""

    def __init__(self, per_key: int, total: int) -> None:
        self.per_key = per_key
        self.total = total
        self.lock = Lock()
        self.deadline = 0.0
        self.used = 0
        self.keys: Counter[str] = Counter()

    def check(self, key: str) -> None:
        with self.lock:
            now = monotonic()
            if now >= self.deadline:
                self.deadline = now + 60
                self.used = 0
                self.keys.clear()
            if self.used >= self.total or self.keys[key] >= self.per_key:
                raise AppError(429, "portal_limited", "Muitas solicitações. Aguarde um minuto.")
            self.used += 1
            self.keys[key] += 1


reads = RateLimit(per_key=120, total=600)
decisions = RateLimit(per_key=10, total=60)
issues = RateLimit(per_key=12, total=120)
revocations = RateLimit(per_key=12, total=120)


def public_digest(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> str:
    token = credentials.credentials if credentials else ""
    digest = token_digest(token) if TOKEN_PATTERN.fullmatch(token) else ""
    limit = reads if request.method == "GET" else decisions
    limit.check(digest)
    if not digest or len(request.headers.getlist("authorization")) != 1:
        raise unavailable()
    return digest

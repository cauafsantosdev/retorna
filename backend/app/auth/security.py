import hashlib
import hmac
import re
from collections import Counter
from secrets import token_urlsafe
from threading import BoundedSemaphore, Lock
from time import monotonic

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

COOKIE_NAME = "retorna_session"
TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}")
PASSWORD_HASHER = PasswordHasher()
HASH_SLOTS = BoundedSemaphore(3)
DUMMY_HASH = PASSWORD_HASHER.hash(token_urlsafe(32))


def hash_password(password: str) -> str:
    with HASH_SLOTS:
        return PASSWORD_HASHER.hash(password)


def check_password(password: str, password_hash: str | None) -> bool:
    try:
        with HASH_SLOTS:
            verified = PASSWORD_HASHER.verify(password_hash or DUMMY_HASH, password)
    except (InvalidHashError, VerificationError):
        return False
    return verified and password_hash is not None


def session_digest(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def csrf_token(token: str) -> str:
    return hmac.new(token.encode("ascii"), b"retorna/csrf/v1", hashlib.sha256).hexdigest()


class LoginLimiter:
    """Bound Argon2 work per worker with an account and a shared one-minute quota."""

    window_seconds = 60
    account_limit = 8
    total_limit = 60

    def __init__(self) -> None:
        self.lock = Lock()
        self.deadline = 0.0
        self.total = 0
        self.accounts: Counter[str] = Counter()

    def admit(self, email: str) -> bool:
        with self.lock:
            now = monotonic()
            if now >= self.deadline:
                self.deadline = now + self.window_seconds
                self.total = 0
                self.accounts.clear()
            if self.total >= self.total_limit or self.accounts[email] >= self.account_limit:
                return False
            self.total += 1
            self.accounts[email] += 1
            return True


login_limiter = LoginLimiter()

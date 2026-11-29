from __future__ import annotations

import os
import shutil
import stat
from collections.abc import Iterator
from contextlib import contextmanager, suppress
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, BinaryIO, Protocol
from uuid import UUID

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.config import get_settings

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client


class StorageError(Exception):
    """A private object operation failed."""


class ObjectMissing(StorageError):
    """The requested object no longer exists."""


class ObjectReader(Protocol):
    def read(self, size: int) -> bytes: ...
    def close(self) -> None: ...


class Storage(Protocol):
    def put(self, key: UUID, source: BinaryIO, size: int, media_type: str) -> None: ...
    def open(self, key: UUID) -> ObjectReader: ...
    def delete(self, key: UUID) -> None: ...


class LocalStorage:
    def __init__(self, root: Path) -> None:
        self.root = root

    @contextmanager
    def directory(self) -> Iterator[int]:
        """Open only the configured directory and address objects relative to its descriptor."""
        parts = self.root.parts
        if not self.root.is_absolute() or len(parts) < 2 or ".." in parts:
            raise StorageError("invalid storage root")
        flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
        try:
            fd = os.open(parts[0], flags)
            try:
                for part in parts[1:]:
                    next_fd = os.open(part, flags, dir_fd=fd)
                    os.close(fd)
                    fd = next_fd
                yield fd
            finally:
                os.close(fd)
        except OSError:
            raise StorageError("local storage unavailable") from None

    def put(self, key: UUID, source: BinaryIO, size: int, media_type: str) -> None:
        with self.directory() as directory:
            temp = f"{key.hex}.tmp"
            flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW
            fd = os.open(temp, flags, mode=0o600, dir_fd=directory)
            try:
                with os.fdopen(fd, "wb") as target:
                    shutil.copyfileobj(source, target)
                    target.flush()
                    os.fsync(target.fileno())
                os.replace(temp, key.hex, src_dir_fd=directory, dst_dir_fd=directory)
                os.fsync(directory)
            finally:
                with suppress(FileNotFoundError):
                    os.unlink(temp, dir_fd=directory)

    def open(self, key: UUID) -> BinaryIO:
        with self.directory() as directory:
            try:
                fd = os.open(key.hex, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
            except FileNotFoundError:
                raise ObjectMissing("object missing") from None
            try:
                if not stat.S_ISREG(os.fstat(fd).st_mode):
                    raise StorageError("invalid object")
                return os.fdopen(fd, "rb")
            except BaseException:
                os.close(fd)
                raise

    def delete(self, key: UUID) -> None:
        with self.directory() as directory:
            for name in (key.hex, f"{key.hex}.tmp"):
                with suppress(FileNotFoundError):
                    os.unlink(name, dir_fd=directory)
            os.fsync(directory)


class S3Storage:
    def __init__(self, client: S3Client, bucket: str) -> None:
        self.client = client
        self.bucket = bucket

    def put(self, key: UUID, source: BinaryIO, size: int, media_type: str) -> None:
        try:
            self.client.put_object(
                Bucket=self.bucket,
                Key=key.hex,
                Body=source,
                ContentType=media_type,
                ContentLength=size,
            )
        except (BotoCoreError, ClientError, OSError):
            raise StorageError("object write failed") from None

    def open(self, key: UUID) -> ObjectReader:
        try:
            return self.client.get_object(Bucket=self.bucket, Key=key.hex)["Body"]
        except ClientError as error:
            if error.response["Error"].get("Code") in {"NoSuchKey", "NotFound", "404"}:
                raise ObjectMissing("object missing") from None
            raise StorageError("object read failed") from None
        except BotoCoreError:
            raise StorageError("object read failed") from None

    def delete(self, key: UUID) -> None:
        try:
            self.client.delete_object(Bucket=self.bucket, Key=key.hex)
        except (BotoCoreError, ClientError):
            raise StorageError("object deletion failed") from None


@lru_cache
def get_storage() -> Storage:
    settings = get_settings()
    if settings.storage_backend == "local":
        return LocalStorage(settings.local_storage_path)

    assert settings.s3_bucket and settings.s3_access_key_id and settings.s3_secret_access_key
    return S3Storage(
        boto3.client(
            "s3",
            endpoint_url=str(settings.s3_endpoint_url).rstrip("/"),
            region_name=settings.s3_region,
            aws_access_key_id=settings.s3_access_key_id.get_secret_value(),
            aws_secret_access_key=settings.s3_secret_access_key.get_secret_value(),
            config=Config(
                connect_timeout=3,
                read_timeout=10,
                retries={"total_max_attempts": 2},
                s3={"addressing_style": "path"},
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
            ),
        ),
        settings.s3_bucket,
    )

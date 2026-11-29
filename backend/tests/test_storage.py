from io import BytesIO
from pathlib import Path
from uuid import uuid4

import boto3
import pytest
from botocore.response import StreamingBody
from botocore.stub import Stubber
from pydantic import HttpUrl, SecretStr, ValidationError

from app.config import Settings
from app.evidence.storage import LocalStorage, ObjectMissing, S3Storage, StorageError


def test_local_storage_private_atomic_and_symlink_safe(tmp_path: Path) -> None:
    root = tmp_path / "uploads"
    root.mkdir()
    storage = LocalStorage(root)
    key = uuid4()
    storage.put(key, BytesIO(b"conteudo"), 8, "image/jpeg")
    assert sorted(p.name for p in root.iterdir()) == [key.hex]
    assert (root / key.hex).stat().st_mode & 0o777 == 0o600
    with LocalStorage(root).open(key) as file:
        assert file.read() == b"conteudo"
    storage.delete(key)
    storage.delete(key)
    with pytest.raises(ObjectMissing):
        storage.open(key)

    outside = tmp_path / "external"
    outside.write_bytes(b"privado")
    (root / key.hex).symlink_to(outside)
    with pytest.raises(StorageError):
        storage.open(key)
    storage.delete(key)
    assert outside.read_bytes() == b"privado"

    root_alias = tmp_path / "alias"
    root_alias.symlink_to(root, target_is_directory=True)
    with pytest.raises(StorageError):
        LocalStorage(root_alias).delete(key)


def test_s3_protocol_with_botocore_stub() -> None:
    key = uuid4()
    endpoint = "https://r2.example.com"
    client = boto3.client(
        "s3",
        endpoint_url=endpoint,
        region_name="auto",
        aws_access_key_id="ficticio",
        aws_secret_access_key="ficticio",
    )
    storage = S3Storage(client, "retorna-teste")
    common = {"Bucket": "retorna-teste", "Key": key.hex}
    content = b"evidencia"
    source = BytesIO(content)
    with Stubber(client) as stub:
        stub.add_response(
            "put_object",
            {},
            {
                **common,
                "Body": source,
                "ContentType": "application/pdf",
                "ContentLength": len(content),
            },
        )
        stub.add_response(
            "get_object",
            {"Body": StreamingBody(BytesIO(content), len(content))},
            common,
        )
        stub.add_response("delete_object", {}, common)
        stub.add_client_error(
            "get_object", "NoSuchKey", http_status_code=404, expected_params=common
        )
        stub.add_client_error(
            "delete_object", "AccessDenied", http_status_code=403, expected_params=common
        )
        storage.put(key, source, len(content), "application/pdf")
        reader = storage.open(key)
        try:
            assert reader.read(100) == content
        finally:
            reader.close()
        storage.delete(key)
        with pytest.raises(ObjectMissing):
            storage.open(key)
        with pytest.raises(StorageError):
            storage.delete(key)
        stub.assert_no_pending_responses()


def test_production_requires_private_s3_configuration() -> None:
    settings = {"app_env": "production", "app_base_url": HttpUrl("https://retorna.example.com")}
    with pytest.raises(ValidationError):
        Settings.model_validate(settings)
    configured = Settings.model_validate(
        {
            **settings,
            "database_url": SecretStr("postgresql+psycopg://local.example.com/test"),
            "storage_backend": "s3",
            "s3_endpoint_url": "https://r2.example.com",
            "s3_access_key_id": "ficticio",
            "s3_secret_access_key": "ficticio",
            "s3_bucket": "retorna-teste",
        }
    )
    assert configured.s3_endpoint_url == HttpUrl("https://r2.example.com")

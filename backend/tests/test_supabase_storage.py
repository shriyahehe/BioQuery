from pathlib import Path

import httpx
import pytest

from computational_engine.storage.supabase_storage import (
    StorageProviderError,
    delete_dataset_object,
    upload_dataset_object,
)

USER = "11111111-1111-4111-8111-111111111111"
DATASET = "22222222-2222-4222-8222-222222222222"
KEY = f"{USER}/{DATASET}/matrix.csv.gz"


@pytest.mark.asyncio
async def test_upload_streams_file_with_user_jwt_and_private_bucket(tmp_path: Path):
    payload = b"matrix-content" * 100
    path = tmp_path / "matrix.csv.gz"
    path.write_bytes(payload)
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["headers"] = request.headers
        captured["body"] = request.read()
        return httpx.Response(200, json={"Key": KEY})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        stored_key = await upload_dataset_object(
            supabase_url="https://example.supabase.co",
            publishable_key="sb_publishable_test",
            access_token="user-jwt",
            user_id=USER,
            object_key=KEY,
            file_path=path,
            content_type="application/gzip",
            client=client,
        )

    assert stored_key == KEY
    assert "/storage/v1/object/bioquery-datasets/" in captured["url"]
    assert captured["headers"]["authorization"] == "Bearer user-jwt"
    assert captured["headers"]["apikey"] == "sb_publishable_test"
    assert captured["headers"]["x-upsert"] == "false"
    assert captured["body"] == payload


@pytest.mark.asyncio
async def test_upload_rejects_cross_user_or_traversal_keys(tmp_path: Path):
    path = tmp_path / "matrix.csv"
    path.write_bytes(b"data")
    for bad_key in (f"other-user/{DATASET}/matrix.csv", f"{USER}/{DATASET}/../matrix.csv"):
        with pytest.raises(ValueError, match="Object key"):
            await upload_dataset_object(
                supabase_url="https://example.supabase.co",
                publishable_key="key",
                access_token="jwt",
                user_id=USER,
                object_key=bad_key,
                file_path=path,
            )


@pytest.mark.asyncio
async def test_upload_rejects_empty_files(tmp_path: Path):
    path = tmp_path / "empty.csv"
    path.write_bytes(b"")
    with pytest.raises(ValueError, match="non-empty"):
        await upload_dataset_object(
            supabase_url="https://example.supabase.co",
            publishable_key="key",
            access_token="jwt",
            user_id=USER,
            object_key=KEY,
            file_path=path,
        )


@pytest.mark.asyncio
async def test_upload_surfaces_provider_failure_without_leaking_response_body(tmp_path: Path):
    path = tmp_path / "matrix.csv"
    path.write_bytes(b"data")

    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda request: httpx.Response(403, text="private provider details"))
    ) as client:
        with pytest.raises(StorageProviderError, match="HTTP 403") as error:
            await upload_dataset_object(
                supabase_url="https://example.supabase.co",
                publishable_key="key",
                access_token="jwt",
                user_id=USER,
                object_key=KEY,
                file_path=path,
                client=client,
            )
    assert "private provider details" not in str(error.value)


@pytest.mark.asyncio
async def test_delete_uses_user_jwt_and_exact_object_key():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["json"] = request.read()
        captured["authorization"] = request.headers["authorization"]
        return httpx.Response(200, json={"message": "deleted"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await delete_dataset_object(
            supabase_url="https://example.supabase.co",
            publishable_key="key",
            access_token="jwt",
            user_id=USER,
            object_key=KEY,
            client=client,
        )

    assert captured["authorization"] == "Bearer jwt"
    assert captured["json"] == b'{"prefixes":["' + KEY.encode() + b'"]}'

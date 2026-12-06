"""User-scoped Supabase Storage adapter for biological dataset artifacts.

All requests carry the caller's verified JWT and the public publishable key.
No service-role credential is used or accepted by this module.
"""
from __future__ import annotations

import asyncio
from pathlib import Path
import re
from typing import AsyncIterator
from urllib.parse import quote

import httpx

BUCKET = "bioquery-datasets"
CHUNK_SIZE = 1024 * 1024
_SAFE_SEGMENT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
TIMEOUT = httpx.Timeout(connect=5.0, read=60.0, write=60.0, pool=5.0)


class StorageProviderError(RuntimeError):
    """Supabase Storage rejected or could not complete an object operation."""


def _validate_object_key(object_key: str, user_id: str) -> str:
    parts = object_key.split("/")
    if len(parts) != 3 or parts[0] != user_id or any(
        not _SAFE_SEGMENT.fullmatch(part) or part in {".", ".."} for part in parts
    ):
        raise ValueError("Object key must be <user_id>/<dataset_id>/<filename> using safe path segments")
    return "/".join(parts)


def _headers(publishable_key: str, access_token: str) -> dict[str, str]:
    if not publishable_key.strip() or not access_token.strip():
        raise ValueError("Supabase publishable key and user access token are required")
    return {
        "apikey": publishable_key,
        "Authorization": f"Bearer {access_token}",
    }


async def _file_chunks(path: Path) -> AsyncIterator[bytes]:
    handle = await asyncio.to_thread(path.open, "rb")
    try:
        while True:
            chunk = await __import__("asyncio").to_thread(handle.read, CHUNK_SIZE)
            if not chunk:
                break
            yield chunk
    finally:
        await __import__("asyncio").to_thread(handle.close)


async def upload_dataset_object(
    *,
    supabase_url: str,
    publishable_key: str,
    access_token: str,
    user_id: str,
    object_key: str,
    file_path: str | Path,
    content_type: str = "application/octet-stream",
    client: httpx.AsyncClient | None = None,
) -> str:
    """Stream a local artifact to a private bucket under the verified user path."""
    key = _validate_object_key(object_key, user_id)
    path = Path(file_path)
    if not path.is_file() or path.stat().st_size <= 0:
        raise ValueError("Dataset artifact must be a non-empty regular file")
    if not content_type or len(content_type) > 128 or "\r" in content_type or "\n" in content_type:
        raise ValueError("Invalid content type")

    url = f"{supabase_url.rstrip('/')}/storage/v1/object/{BUCKET}/" + quote(key, safe="/")
    headers = {
        **_headers(publishable_key, access_token),
        "Content-Type": content_type,
        "x-upsert": "false",
    }
    owns_client = client is None
    active_client = client or httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False)
    try:
        response = await active_client.post(url, headers=headers, content=_file_chunks(path))
        if response.status_code not in {200, 201}:
            raise StorageProviderError(f"Supabase Storage upload failed with HTTP {response.status_code}")
    except (httpx.TimeoutException, httpx.NetworkError) as exc:
        raise StorageProviderError("Supabase Storage is temporarily unavailable") from exc
    finally:
        if owns_client:
            await active_client.aclose()
    return key


async def delete_dataset_object(
    *,
    supabase_url: str,
    publishable_key: str,
    access_token: str,
    user_id: str,
    object_key: str,
    client: httpx.AsyncClient | None = None,
) -> None:
    """Delete an object using the same user-scoped RLS context."""
    key = _validate_object_key(object_key, user_id)
    url = f"{supabase_url.rstrip('/')}/storage/v1/object/{BUCKET}"
    owns_client = client is None
    active_client = client or httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False)
    try:
        response = await active_client.request(
            "DELETE",
            url,
            headers={
                **_headers(publishable_key, access_token),
                "Content-Type": "application/json",
            },
            json={"prefixes": [key]},
        )
        if response.status_code not in {200, 204}:
            raise StorageProviderError(f"Supabase Storage delete failed with HTTP {response.status_code}")
    except (httpx.TimeoutException, httpx.NetworkError) as exc:
        raise StorageProviderError("Supabase Storage is temporarily unavailable") from exc
    finally:
        if owns_client:
            await active_client.aclose()

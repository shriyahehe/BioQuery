from pathlib import Path

import httpx
import pytest

from computational_engine.common.contracts import ContractError
from computational_engine.geo_ingestion import (
    download_geo_processed_file,
    validate_geo_processed_url,
)


URL = "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE12345/suppl/GSE12345_series_matrix.txt.gz"


def test_geo_url_requires_expected_series_path_and_ncbi_host():
    assert validate_geo_processed_url("gse12345", URL) == "GSE12345"

    invalid_urls = [
        "http://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE12345/file.txt",
        "https://example.com/geo/series/GSE12nnn/GSE12345/file.txt",
        "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE99999/file.txt",
        "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE12345/file.txt?token=x",
    ]
    for url in invalid_urls:
        with pytest.raises(ContractError):
            validate_geo_processed_url("GSE12345", url)


@pytest.mark.asyncio
async def test_download_geo_file_streams_and_returns_checksum(tmp_path: Path):
    payload = b"sample\tcontrol\ttreated\nGENE1\t1\t2\n"

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.host == "ftp.ncbi.nlm.nih.gov"
        return httpx.Response(200, content=payload, headers={"content-length": str(len(payload))})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = tmp_path / "matrix.txt.gz"
        version = await download_geo_processed_file("GSE12345", URL, target, client=client)

    import hashlib

    assert target.read_bytes() == payload
    assert version.version == 1
    assert version.file_format == "gz"
    assert version.size_bytes == len(payload)
    assert version.sha256 == hashlib.sha256(payload).hexdigest()
    assert version.source_url == URL


@pytest.mark.asyncio
async def test_download_rejects_declared_oversized_file_without_leaving_partial_file(tmp_path: Path):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"too large", headers={"content-length": "9"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = tmp_path / "matrix.txt.gz"
        with pytest.raises(ValueError, match="ingestion limit"):
            await download_geo_processed_file("GSE12345", URL, target, max_bytes=8, client=client)

    assert not target.exists()
    assert not target.with_name(target.name + ".part").exists()


@pytest.mark.asyncio
async def test_download_rejects_stream_that_exceeds_limit(tmp_path: Path):
    payload = b"0123456789"

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=payload)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = tmp_path / "matrix.txt.gz"
        with pytest.raises(ValueError, match="ingestion limit"):
            await download_geo_processed_file("GSE12345", URL, target, max_bytes=5, client=client)

    assert not target.exists()
    assert not target.with_name(target.name + ".part").exists()

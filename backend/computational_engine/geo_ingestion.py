"""Bounded retrieval of selected processed files from NCBI GEO.

This module intentionally does not crawl or bulk-download raw sequencing data.
Callers must select a specific processed-file URL from a GEO record first.
"""
from __future__ import annotations

import hashlib
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin
import re
from urllib.parse import urlparse

import httpx

from computational_engine.common.contracts import ContractError, DatasetReference, DatasetSource
from computational_engine.common.dataset_registry import DatasetVersion

GEO_ALLOWED_HOSTS = {"ftp.ncbi.nlm.nih.gov", "www.ncbi.nlm.nih.gov", "ncbi.nlm.nih.gov"}
GEO_SERIES_PATH = re.compile(r"/geo/series/[^/]+/(GSE\d+)(?:/|$)", re.IGNORECASE)
DEFAULT_MAX_BYTES = 100 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024
TIMEOUT = httpx.Timeout(connect=5.0, read=30.0, write=10.0, pool=5.0)


def validate_geo_processed_url(accession: str, url: str) -> str:
    """Validate a selected HTTPS GEO series file URL and return canonical accession."""
    reference = DatasetReference(DatasetSource.NCBI_GEO, accession)
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in GEO_ALLOWED_HOSTS:
        raise ContractError("GEO file URLs must use HTTPS on an approved NCBI host")
    if parsed.username or parsed.password or parsed.port not in {None, 443}:
        raise ContractError("GEO file URL must not contain credentials or a non-standard port")
    match = GEO_SERIES_PATH.search(parsed.path)
    if not match or match.group(1).upper() != reference.accession:
        raise ContractError("GEO file URL must point inside the requested series directory")
    if parsed.query or parsed.fragment:
        raise ContractError("GEO file URL must not contain query parameters or fragments")
    return reference.accession


async def download_geo_processed_file(
    accession: str,
    url: str,
    destination: str | Path,
    *,
    max_bytes: int = DEFAULT_MAX_BYTES,
    client: httpx.AsyncClient | None = None,
) -> DatasetVersion:
    """Download one selected processed GEO file with a strict byte ceiling.

    The destination is written atomically via a temporary sibling file. The
    returned version records the checksum and source URL; object storage upload
    remains a separate adapter responsibility.
    """
    normalized_accession = validate_geo_processed_url(accession, url)
    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int) or max_bytes < 1:
        raise ContractError("max_bytes must be a positive integer")

    target = Path(destination)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(target.name + ".part")
    digest = hashlib.sha256()
    total = 0
    owns_client = client is None

    try:
        active_client = client or httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False)
        try:
            async with active_client.stream(
                "GET",
                url,
                headers={"User-Agent": "BioQuery/1.0 (NCBI GEO processed data ingestion)"},
            ) as response:
                if response.status_code != 200:
                    raise RuntimeError(f"NCBI GEO returned HTTP {response.status_code}")
                if response.headers.get("content-length"):
                    try:
                        declared_size = int(response.headers["content-length"])
                    except ValueError as exc:
                        raise RuntimeError("NCBI GEO returned an invalid content length") from exc
                    if declared_size < 0 or declared_size > max_bytes:
                        raise ValueError(f"GEO file exceeds the {max_bytes}-byte ingestion limit")

                with temporary.open("wb") as handle:
                    async for chunk in response.aiter_bytes(CHUNK_SIZE):
                        if not chunk:
                            continue
                        total += len(chunk)
                        if total > max_bytes:
                            raise ValueError(f"GEO file exceeds the {max_bytes}-byte ingestion limit")
                        digest.update(chunk)
                        handle.write(chunk)
        finally:
            if owns_client:
                await active_client.aclose()

        if total == 0:
            raise ValueError("NCBI GEO returned an empty file")
        temporary.replace(target)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise

    suffix = target.suffix.lstrip(".").lower() or "data"
    return DatasetVersion(
        version=1,
        file_format=suffix,
        size_bytes=total,
        sha256=digest.hexdigest(),
        source_url=url,
    )


class _DirectoryLinks(HTMLParser):
    """Extract hrefs from the NCBI GEO directory index without executing markup."""

    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "a":
            return
        href = dict(attrs).get("href")
        if href:
            self.links.append(href)


def geo_series_directory(accession: str) -> str:
    """Return the canonical NCBI FTP supplementary directory for a GSE accession."""
    reference = DatasetReference(DatasetSource.NCBI_GEO, accession)
    if not reference.accession.startswith("GSE"):
        raise ContractError("GEO processed-file discovery requires a GSE series accession")
    digits = "".join(character for character in reference.accession if character.isdigit())
    bucket = digits[:-3] + "nnn" if len(digits) > 3 else "nnn"
    return f"https://ftp.ncbi.nlm.nih.gov/geo/series/GSE{bucket}/{reference.accession}/suppl/"


def _is_processed_candidate(filename: str) -> bool:
    lower = filename.lower()
    if lower.endswith((".fastq", ".fastq.gz", ".fq", ".fq.gz", ".sra", ".bam", ".cram")):
        return False
    return lower.endswith((
        ".txt.gz", ".tsv.gz", ".csv.gz", ".soft.gz", ".mtx.gz",
        ".h5", ".h5ad", ".rds", ".txt", ".tsv", ".csv",
    ))


async def list_geo_processed_files(
    accession: str,
    *,
    client: httpx.AsyncClient | None = None,
    max_results: int = 25,
) -> dict[str, object]:
    """List candidate processed files for one GEO series; never selects or downloads raw reads."""
    reference = DatasetReference(DatasetSource.NCBI_GEO, accession)
    if isinstance(max_results, bool) or not isinstance(max_results, int) or not 1 <= max_results <= 25:
        raise ContractError("max_results must be between 1 and 25")
    directory = geo_series_directory(reference.accession)
    owns_client = client is None
    active_client = client or httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False)
    try:
        response = await active_client.get(
            directory,
            headers={"User-Agent": "BioQuery/1.0 (NCBI GEO processed data discovery)"},
        )
        if response.status_code != 200:
            raise RuntimeError(f"NCBI GEO directory returned HTTP {response.status_code}")
        parser = _DirectoryLinks()
        parser.feed(response.text)
        candidates = []
        for href in parser.links:
            if href in {"../", "./"} or "/" in href or not _is_processed_candidate(href):
                continue
            url = urljoin(directory, href)
            try:
                validate_geo_processed_url(reference.accession, url)
            except ContractError:
                continue
            candidates.append({
                "filename": href,
                "url": url,
                "file_type": "series_matrix" if "series_matrix" in href.lower() else "processed",
            })
        candidates.sort(key=lambda item: (
            item["file_type"] != "series_matrix",
            str(item["filename"]).lower(),
        ))
        return {
            "accession": reference.accession,
            "directory_url": directory,
            "files": candidates[:max_results],
            "count": min(len(candidates), max_results),
            "notice": "Processed-file candidates only. Raw sequencing reads are intentionally excluded.",
        }
    except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError) as exc:
        raise RuntimeError("NCBI GEO file listing is temporarily unavailable") from exc
    finally:
        if owns_client:
            await active_client.aclose()

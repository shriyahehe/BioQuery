"""UniProtKB FASTA retrieval and sequence-analysis orchestration."""
from __future__ import annotations

import asyncio
import math

import httpx

from computational_engine.common.contracts import (
    ContractError,
    DatasetReference,
    DatasetSource,
)
from computational_engine.protein.sequence import analyze_protein_sequence, parse_fasta

UNIPROT_FASTA_URL = "https://rest.uniprot.org/uniprotkb/{accession}.fasta"
USER_AGENT = "BioQuery/1.0 (protein sequence analysis)"
RETRYABLE_STATUSES = {429, 500, 502, 503, 504}


class UniProtProviderError(RuntimeError):
    """UniProtKB could not provide a valid FASTA response."""


async def _request_fasta(accession: str) -> str:
    """Retrieve one UniProtKB FASTA record with bounded retries and timeouts."""
    last_error: Exception | None = None
    timeout = httpx.Timeout(connect=5.0, read=30.0, write=10.0, pool=5.0)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        for attempt in range(3):
            try:
                response = await client.get(
                    UNIPROT_FASTA_URL.format(accession=accession),
                    headers={"User-Agent": USER_AGENT, "Accept": "text/plain"},
                )
                if response.status_code in RETRYABLE_STATUSES and attempt < 2:
                    await asyncio.sleep(0.5 * (2 ** attempt))
                    continue
                if response.status_code == 404:
                    raise UniProtProviderError(f"UniProtKB accession {accession} was not found.")
                response.raise_for_status()
                return response.text
            except UniProtProviderError:
                raise
            except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError) as exc:
                last_error = exc
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code not in RETRYABLE_STATUSES:
                    break
                if attempt < 2:
                    await asyncio.sleep(0.5 * (2 ** attempt))
    raise UniProtProviderError("UniProtKB is temporarily unavailable.") from last_error


async def analyze_uniprot_accession(accession: str, *, ph: float = 7.0) -> dict:
    """Fetch a UniProtKB accession, verify its FASTA identity, and analyze it."""
    if isinstance(ph, bool) or not isinstance(ph, (int, float)) or not math.isfinite(ph) or not 0 <= ph <= 14:
        raise ContractError("pH must be a finite number between 0 and 14")
    try:
        reference = DatasetReference(DatasetSource.UNIPROT, accession)
    except ContractError:
        raise
    normalized = reference.accession
    fasta_text = await _request_fasta(normalized)
    records = parse_fasta(fasta_text, max_records=1)
    if len(records) != 1:
        raise UniProtProviderError("UniProtKB returned more than one FASTA record.")

    # UniProt FASTA headers conventionally use >sp|ACCESSION|ENTRY_NAME or
    # >tr|ACCESSION|ENTRY_NAME. Check the accession field, not a substring.
    header_fields = records[0].description.split("|")
    if len(header_fields) < 3 or header_fields[1].strip().upper() != normalized:
        raise UniProtProviderError(
            f"UniProtKB FASTA response did not match requested accession {normalized}."
        )

    result = analyze_protein_sequence(records[0], ph=ph)
    return {
        "source": "UniProtKB",
        "accession": normalized,
        "source_url": f"https://www.uniprot.org/uniprotkb/{normalized}",
        "analysis": result.to_dict(),
    }

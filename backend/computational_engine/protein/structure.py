"""RCSB PDB entry and polymer-entity metadata retrieval.

This adapter retrieves bounded descriptive metadata only. It does not download
coordinates, calculate structural quality, or infer biological function.
"""
from __future__ import annotations

import asyncio
import re
from typing import Any
from urllib.parse import quote

import httpx

from computational_engine.common.contracts import ContractError, DatasetReference, DatasetSource

RCSB_ENTRY_URL = "https://data.rcsb.org/rest/v1/core/entry/{pdb_id}"
RCSB_POLYMER_ENTITY_URL = "https://data.rcsb.org/rest/v1/core/polymer_entity/{pdb_id}/{entity_id}"
PDB_ID_PATTERN = re.compile(r"^[0-9][A-Z0-9]{3}$")
MAX_POLYMER_ENTITIES = 10
TIMEOUT = httpx.Timeout(connect=5.0, read=20.0, write=10.0, pool=5.0)
USER_AGENT = "BioQuery/1.0 (RCSB PDB structure metadata)"


class RCSBProviderError(RuntimeError):
    """RCSB PDB could not provide a valid structure metadata response."""


async def _get_json(client: httpx.AsyncClient, url: str) -> dict[str, Any]:
    last_error: Exception | None = None
    for attempt in range(3):
        try:
            response = await client.get(url, headers={"User-Agent": USER_AGENT})
            if response.status_code in {429, 500, 502, 503, 504} and attempt < 2:
                await asyncio.sleep(0.25 * (2 ** attempt))
                continue
            if response.status_code == 404:
                raise RCSBProviderError("The requested PDB entry or polymer entity was not found.")
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, dict):
                raise RCSBProviderError("RCSB returned an unexpected metadata response.")
            return payload
        except RCSBProviderError:
            raise
        except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError, ValueError) as exc:
            last_error = exc
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code not in {429, 500, 502, 503, 504}:
                break
            if attempt < 2:
                await asyncio.sleep(0.25 * (2 ** attempt))
    raise RCSBProviderError("RCSB PDB is temporarily unavailable.") from last_error


def _positive_resolution(entry: dict[str, Any]) -> float | None:
    info = entry.get("rcsb_entry_info", {})
    candidates = info.get("resolution_combined") if isinstance(info, dict) else None
    if isinstance(candidates, list):
        valid = [value for value in candidates if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0]
        return float(min(valid)) if valid else None
    return None


def _normalize_entity(entity_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    entity_poly = payload.get("entity_poly", {})
    polymer = payload.get("rcsb_polymer_entity", {})
    identifiers = payload.get("rcsb_polymer_entity_container_identifiers", {})
    sequence = entity_poly.get("pdbx_seq_one_letter_code_can", "") if isinstance(entity_poly, dict) else ""
    sequence_length = len("".join(sequence.split())) if isinstance(sequence, str) and sequence else None
    sources = payload.get("rcsb_entity_source_organism", [])
    organisms = sorted({
        item.get("ncbi_scientific_name")
        for item in sources
        if isinstance(item, dict) and item.get("ncbi_scientific_name")
    }) if isinstance(sources, list) else []
    chains = identifiers.get("auth_asym_ids", []) if isinstance(identifiers, dict) else []
    return {
        "entity_id": entity_id,
        "description": polymer.get("pdbx_description") if isinstance(polymer, dict) else None,
        "polymer_type": entity_poly.get("type") if isinstance(entity_poly, dict) else None,
        "sequence_length": sequence_length,
        "author_chain_ids": chains if isinstance(chains, list) else [],
        "organisms": organisms,
    }


async def get_structure_metadata(pdb_id: str) -> dict[str, Any]:
    """Fetch one PDB entry and up to ten associated polymer entity summaries."""
    try:
        reference = DatasetReference(DatasetSource.RCSB_PDB, pdb_id)
    except (ContractError, AttributeError) as exc:
        raise ContractError("pdb_id must be a valid four-character RCSB PDB identifier") from exc
    normalized_id = reference.accession

    async with httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=True) as client:
        entry = await _get_json(client, RCSB_ENTRY_URL.format(pdb_id=quote(normalized_id)))
        identifiers = entry.get("rcsb_entry_container_identifiers", {})
        entity_ids = identifiers.get(" polymer_entity_ids") if isinstance(identifiers, dict) else None
        if entity_ids is None and isinstance(identifiers, dict):
            entity_ids = identifiers.get("polymer_entity_ids", [])
        if not isinstance(entity_ids, list):
            entity_ids = []
        entity_ids = [str(item) for item in entity_ids[:MAX_POLYMER_ENTITIES] if str(item).isdigit()]
        entity_payloads = await asyncio.gather(*(
            _get_json(client, RCSB_POLYMER_ENTITY_URL.format(
                pdb_id=quote(normalized_id), entity_id=quote(entity_id)
            ))
            for entity_id in entity_ids
        ), return_exceptions=True)

    entities = []
    for entity_id, payload in zip(entity_ids, entity_payloads):
        if isinstance(payload, Exception):
            continue
        entities.append(_normalize_entity(entity_id, payload))

    struct = entry.get("struct", {})
    methods = sorted({
        item.get("method")
        for item in entry.get("exptl", [])
        if isinstance(item, dict) and item.get("method")
    })
    return {
        "pdb_id": normalized_id,
        "title": struct.get("title") if isinstance(struct, dict) else None,
        "experimental_methods": methods,
        "resolution_angstrom": _positive_resolution(entry),
        "deposition_date": entry.get("rcsb_accession_info", {}).get("deposit_date"),
        "release_date": entry.get("rcsb_accession_info", {}).get("initial_release_date"),
        "polymer_entity_count": len(entity_ids),
        "polymer_entities": entities,
        "source": "RCSB PDB",
        "source_url": f"https://www.rcsb.org/structure/{normalized_id}",
    }

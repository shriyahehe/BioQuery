"""Read-only clients for public biological data repositories.

This module deliberately retrieves discovery metadata only. It does not download
large expression matrices or infer biological results. Provider-specific response
formats are normalized into stable, source-attributed records for BioQuery.
"""
from __future__ import annotations

import re
from typing import Any
from urllib.parse import quote

import httpx

DEFAULT_TIMEOUT = httpx.Timeout(connect=5.0, read=20.0, write=10.0, pool=5.0)
MAX_RESULTS = 25
RETRYABLE_STATUSES = {429, 500, 502, 503, 504}


class ProviderError(RuntimeError):
    """A public data provider could not return a valid response."""


def _bounded_limit(value: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ValueError("limit must be an integer between 1 and 25")
    return min(value, MAX_RESULTS)


def _nonempty(value: str, field: str, max_length: int = 200) -> str:
    normalized = value.strip() if isinstance(value, str) else ""
    if not normalized:
        raise ValueError(f"{field} must not be empty")
    if len(normalized) > max_length:
        raise ValueError(f"{field} must be {max_length} characters or fewer")
    return normalized


async def _get_json(url: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    """GET JSON with bounded transient retries and a strict timeout."""
    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT, follow_redirects=True) as client:
        last_error: Exception | None = None
        for attempt in range(3):
            try:
                response = await client.get(
                    url,
                    params=params,
                    headers={"User-Agent": "BioQuery/1.0 (public research data client)"},
                )
                if response.status_code in RETRYABLE_STATUSES and attempt < 2:
                    await __import__("asyncio").sleep(0.5 * (2 ** attempt))
                    continue
                response.raise_for_status()
                payload = response.json()
                if not isinstance(payload, dict):
                    raise ProviderError("The data provider returned an unexpected response.")
                return payload
            except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError, ValueError) as exc:
                last_error = exc
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code not in RETRYABLE_STATUSES:
                    break
                if attempt < 2:
                    await __import__("asyncio").sleep(0.5 * (2 ** attempt))
        raise ProviderError("The biological data provider is temporarily unavailable.") from last_error


async def search_geo(query: str, limit: int = 10) -> dict[str, Any]:
    """Search GEO DataSets and return study-level metadata.

    GEO's public E-utilities endpoint is used for discovery. This function does
    not fetch supplementary files or expression matrices.
    """
    term = _nonempty(query, "query")
    count = _bounded_limit(limit)
    search = await _get_json(
        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi",
        {"db": "gds", "term": term, "retmode": "json", "retmax": count, "sort": "relevance"},
    )
    ids = search.get("esearchresult", {}).get("idlist", [])
    if not isinstance(ids, list) or not ids:
        return {"count": 0, "studies": [], "source": "NCBI GEO", "query": term}

    summary = await _get_json(
        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi",
        {"db": "gds", "id": ",".join(str(item) for item in ids), "retmode": "json"},
    )
    result = summary.get("result", {})
    studies = []
    for uid in ids:
        item = result.get(str(uid), {})
        if not isinstance(item, dict):
            continue
        accession = item.get("accession") or item.get("gds")
        if not accession:
            continue
        studies.append({
            "accession": str(accession),
            "title": item.get("title"),
            "summary": item.get("summary"),
            "organism": item.get("taxon"),
            "study_type": item.get("gdstype"),
            "platforms": item.get("GPL"),
            "samples": item.get("n_samples"),
            "publication_date": item.get("pdat"),
            "source": "NCBI GEO",
            "source_url": f"https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc={quote(str(accession))}",
        })
    return {"count": len(studies), "studies": studies, "source": "NCBI GEO", "query": term}


async def search_uniprot(query: str, limit: int = 10) -> dict[str, Any]:
    """Search UniProtKB and return protein identity and functional metadata."""
    term = _nonempty(query, "query")
    count = _bounded_limit(limit)
    payload = await _get_json(
        "https://rest.uniprot.org/uniprotkb/search",
        {
            "query": term,
            "format": "json",
            "size": count,
            "fields": "accession,id,protein_name,organism_name,gene_names, Function",
        },
    )
    records = payload.get("results", [])
    proteins = []
    for item in records if isinstance(records, list) else []:
        if not isinstance(item, dict):
            continue
        accession = item.get("primaryAccession")
        if not accession:
            continue
        protein_desc = item.get("proteinDescription", {})
        recommended = protein_desc.get("recommendedName", {})
        full_name = recommended.get("fullName", {}).get("value")
        organism = item.get("organism", {})
        genes = item.get("genes", [])
        gene_names = []
        for gene in genes:
            name = gene.get("geneName", {}).get("value")
            if name:
                gene_names.append(name)
        comments = item.get("comments", [])
        function = next(
            (
                comment.get("texts", [{}])[0].get("value")
                for comment in comments
                if comment.get("commentType") == "FUNCTION" and comment.get("texts")
            ),
            None,
        )
        proteins.append({
            "accession": accession,
            "entry_name": item.get("uniProtkbId"),
            "protein_name": full_name,
            "organism": organism.get("scientificName"),
            "genes": gene_names,
            "function": function,
            "source": "UniProtKB",
            "source_url": f"https://www.uniprot.org/uniprotkb/{quote(accession)}",
        })
    return {"count": len(proteins), "proteins": proteins, "source": "UniProtKB", "query": term}


async def search_pdb(query: str, limit: int = 10) -> dict[str, Any]:
    """Search RCSB PDB for experimentally archived macromolecular structures."""
    term = _nonempty(query, "query")
    count = _bounded_limit(limit)
    payload = await _get_json(
        "https://search.rcsb.org/rcsbsearch/v2/query",
        params=None,
    ) if False else None
    # RCSB expects a structured JSON POST body, handled separately from GET APIs.
    request_body = {
        "query": {
            "type": "terminal",
            "service": "full_text",
            "parameters": {"value": term},
        },
        "return_type": "entry",
        "request_options": {
            "paginate": {"start": 0, " rows": count, "rows": count},
            "results_content_type": ["experimental"],
        },
    }
    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT) as client:
        try:
            response = await client.post(
                "https://search.rcsb.org/rcsbsearch/v2/query",
                json=request_body,
                headers={"User-Agent": "BioQuery/1.0 (public research data client)"},
            )
            if response.status_code == 204:
                return {"count": 0, "structures": [], "source": "RCSB PDB", "query": term}
            response.raise_for_status()
            search_payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise ProviderError("RCSB PDB search is temporarily unavailable.") from exc

    identifiers = [
        item.get("identifier")
        for item in search_payload.get("result_set", [])
        if isinstance(item, dict) and item.get("identifier")
    ][:count]
    if not identifiers:
        return {"count": 0, "structures": [], "source": "RCSB PDB", "query": term}

    data_payload = await _get_json(
        "https://data.rcsb.org/rest/v1/core/entry/" + quote(identifiers[0])
    ) if len(identifiers) == 1 else None
    structures = []
    # Search results already provide identifiers; fetch entry metadata concurrently.
    import asyncio
    async def fetch_entry(identifier: str) -> dict[str, Any] | None:
        try:
            entry = await _get_json(
                "https://data.rcsb.org/rest/v1/core/entry/" + quote(identifier)
            )
        except ProviderError:
            return None
        struct = entry.get("struct", {})
        title = struct.get("title")
        exptl = entry.get("exptl", [])
        methods = sorted({
            method.get("method")
            for method in exptl
            if isinstance(method, dict) and method.get("method")
        })
        return {
            "pdb_id": identifier.upper(),
            "title": title,
            "experimental_methods": methods,
            "source": "RCSB PDB",
            "source_url": f"https://www.rcsb.org/structure/{quote(identifier.upper())}",
        }
    structures = [item for item in await asyncio.gather(*(fetch_entry(i) for i in identifiers)) if item]
    return {"count": len(structures), "structures": structures, "source": "RCSB PDB", "query": term}

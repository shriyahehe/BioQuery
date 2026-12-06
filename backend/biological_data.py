"""Read-only clients for public biological data repositories.

Discovery responses are metadata only. This module does not download large
expression matrices or infer biological results.
"""
from __future__ import annotations

import asyncio
from typing import Any
from urllib.parse import quote

import httpx

DEFAULT_TIMEOUT = httpx.Timeout(connect=5.0, read=20.0, write=10.0, pool=5.0)
MAX_RESULTS = 25
RETRYABLE_STATUSES = {429, 500, 502, 503, 504}
USER_AGENT = "BioQuery/1.0 (public research data client)"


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
    """GET JSON with bounded retries, explicit timeouts, and a stable user agent."""
    last_error: Exception | None = None
    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT, follow_redirects=True) as client:
        for attempt in range(3):
            try:
                response = await client.get(url, params=params, headers={"User-Agent": USER_AGENT})
                if response.status_code in RETRYABLE_STATUSES and attempt < 2:
                    await asyncio.sleep(0.5 * (2 ** attempt))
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
                    await asyncio.sleep(0.5 * (2 ** attempt))
    raise ProviderError("The biological data provider is temporarily unavailable.") from last_error


async def search_geo(query: str, limit: int = 10) -> dict[str, Any]:
    """Search NCBI GEO DataSets and return experiment-level metadata only."""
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
        accession = str(accession)
        studies.append({
            "accession": accession,
            "title": item.get("title"),
            "summary": item.get("summary"),
            "organism": item.get("taxon"),
            "study_type": item.get("gdstype"),
            "platforms": item.get("GPL"),
            "samples": item.get("n_samples"),
            "publication_date": item.get("pdat"),
            "source": "NCBI GEO",
            "source_url": f"https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc={quote(accession)}",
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
            "fields": "accession,id,protein_name,organism_name,gene_names,cc_function",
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
        recommended = item.get("proteinDescription", {}).get("recommendedName", {})
        full_name = recommended.get("fullName", {}).get("value")
        organism = item.get("organism", {})
        gene_names = [
            gene.get("geneName", {}).get("value")
            for gene in item.get("genes", [])
            if gene.get("geneName", {}).get("value")
        ]
        function = next(
            (
                comment.get("texts", [{}])[0].get("value")
                for comment in item.get("comments", [])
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
    """Search RCSB PDB and return archived experimental entry metadata."""
    term = _nonempty(query, "query")
    count = _bounded_limit(limit)
    request_body = {
        "query": {
            "type": "terminal",
            "service": "full_text",
            "parameters": {"value": term},
        },
        "return_type": "entry",
        "request_options": {
            "paginate": {"start": 0, "rows": count},
            "results_content_type": ["experimental"],
        },
    }
    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT) as client:
        try:
            response = await client.post(
                "https://search.rcsb.org/rcsbsearch/v2/query",
                json=request_body,
                headers={"User-Agent": USER_AGENT},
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

    async def fetch_entry(identifier: str) -> dict[str, Any] | None:
        try:
            entry = await _get_json(
                "https://data.rcsb.org/rest/v1/core/entry/" + quote(identifier)
            )
        except ProviderError:
            return None
        struct = entry.get("struct", {})
        methods = sorted({
            method.get("method")
            for method in entry.get("exptl", [])
            if isinstance(method, dict) and method.get("method")
        })
        pdb_id = identifier.upper()
        return {
            "pdb_id": pdb_id,
            "title": struct.get("title"),
            "experimental_methods": methods,
            "source": "RCSB PDB",
            "source_url": f"https://www.rcsb.org/structure/{quote(pdb_id)}",
        }

    structures = [
        item for item in await asyncio.gather(*(fetch_entry(identifier) for identifier in identifiers))
        if item is not None
    ]
    return {"count": len(structures), "structures": structures, "source": "RCSB PDB", "query": term}

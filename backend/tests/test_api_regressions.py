"""Regression tests for existing BioQuery API behavior.

These tests exercise current contracts only. They do not add routes, change
runtime behavior, or call live third-party services.
"""
import sys
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main


client = TestClient(main.app)


@pytest.fixture(autouse=True)
def isolate_api_state():
    """Keep module-level caches and rate-limit buckets isolated per test."""
    previous_cache = main.response_cache.copy()
    previous_limits = main.ai_request_times.copy()
    main.response_cache.clear()
    main.ai_request_times.clear()
    yield
    main.response_cache.clear()
    main.response_cache.update(previous_cache)
    main.ai_request_times.clear()
    main.ai_request_times.update(previous_limits)


def json_response(data, *, status_code=200):
    request = httpx.Request("GET", "https://example.test")
    return httpx.Response(status_code, json=data, request=request)


def text_response(data, *, status_code=200):
    request = httpx.Request("GET", "https://example.test")
    return httpx.Response(status_code, text=data, request=request)


def test_cache_returns_a_copy_and_does_not_expose_cached_mutable_values():
    original = {"papers": [{"pmid": "123", "title": "Original"}]}
    main.cache_set("papers", original, ttl_seconds=60)

    first = main.cache_get("papers")
    first["papers"][0]["title"] = "Changed by caller"

    second = main.cache_get("papers")
    assert second == {"papers": [{"pmid": "123", "title": "Original"}]}


def test_cache_expires_entries(monkeypatch):
    clock = {"now": 100.0}
    monkeypatch.setattr(main.time, "monotonic", lambda: clock["now"])

    main.cache_set("temporary", {"value": 1}, ttl_seconds=5)
    assert main.cache_get("temporary") == {"value": 1}

    clock["now"] = 106.0
    assert main.cache_get("temporary") is None
    assert "temporary" not in main.response_cache


def test_cache_evicts_oldest_entry_when_capacity_is_exceeded(monkeypatch):
    monkeypatch.setattr(main, "CACHE_MAX_ITEMS", 2)

    main.cache_set("first", 1, ttl_seconds=60)
    main.cache_set("second", 2, ttl_seconds=60)
    main.cache_set("third", 3, ttl_seconds=60)

    assert main.cache_get("first") is None
    assert main.cache_get("second") == 2
    assert main.cache_get("third") == 3


def test_pubmed_search_returns_empty_result_without_summary_request(monkeypatch):
    calls = []

    async def fake_pubmed_get(endpoint, params, attempts=3):
        calls.append(endpoint)
        return json_response({"esearchresult": {"idlist": []}})

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)

    response = client.get("/api/pubmed/search", params={"q": "rare query with no matches"})

    assert response.status_code == 200
    assert response.json() == {"count": 0, "papers": []}
    assert calls == ["esearch.fcgi"]


def test_pubmed_search_trims_query_and_reuses_case_insensitive_cache(monkeypatch):
    calls = []

    async def fake_pubmed_get(endpoint, params, attempts=3):
        calls.append((endpoint, params.copy()))
        if endpoint == "esearch.fcgi":
            return json_response({"esearchresult": {"idlist": ["456"]}})
        return json_response({
            "result": {
                "456": {
                    "title": "A paper",
                    "authors": [],
                    "source": "Example Journal",
                    "pubdate": "2025 Dec",
                }
            }
        })

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)

    first = client.get("/api/pubmed/search", params={"q": "  CRISPR  "})
    second = client.get("/api/pubmed/search", params={"q": "crispr"})

    assert first.status_code == 200
    assert second.json() == first.json()
    assert calls[0][1]["term"] == "CRISPR"
    assert len(calls) == 2


def test_pubmed_search_rejects_blank_query():
    response = client.get("/api/pubmed/search", params={"q": "   "})
    assert response.status_code == 400


def test_pubmed_paper_rejects_malformed_xml(monkeypatch):
    async def fake_pubmed_get(endpoint, params, attempts=3):
        return text_response("<PubmedArticle><Article>")

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)

    response = client.get("/api/pubmed/paper/123456")

    assert response.status_code == 502
    assert "unreadable" in response.json()["error"].lower()


def test_pubmed_paper_uses_fallback_title_and_optional_metadata(monkeypatch):
    async def fake_pubmed_get(endpoint, params, attempts=3):
        return text_response("<PubmedArticle><MedlineCitation><Article /></MedlineCitation></PubmedArticle>")

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)

    response = client.get("/api/pubmed/paper/123456")

    assert response.status_code == 200
    assert response.json()["title"] == "Untitled paper"
    assert response.json()["abstract"] is None
    assert response.json()["authors"] is None
    assert response.json()["journal"] is None
    assert response.json()["publication_year"] is None


def test_full_text_rejects_non_numeric_pmid_without_network_call(monkeypatch):
    async def unexpected_request(*args, **kwargs):
        raise AssertionError("PubMed must not be called for an invalid PMID.")

    monkeypatch.setattr(main, "pubmed_get", unexpected_request)

    response = client.get("/api/pubmed/full-text/not-a-pmid")
    assert response.status_code == 400


def test_full_text_ignores_citing_article_link_set(monkeypatch):
    async def fake_pubmed_get(endpoint, params, attempts=3):
        assert params["linkname"] == "pubmed_pmc"
        return json_response({"linksets": [{"linksetdbs": [
            {"linkname": "pubmed_pmc_refs", "dbto": "pmc", "links": ["999"]}
        ]}]})

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)
    response = client.get("/api/pubmed/full-text/123")
    assert response.status_code == 404


def test_full_text_rejects_pmc_article_with_mismatched_pmid(monkeypatch):
    async def fake_pubmed_get(endpoint, params, attempts=3):
        if endpoint == "elink.fcgi":
            return json_response({"linksets": [{"linksetdbs": [
                {"linkname": "pubmed_pmc_refs", "dbto": "pmc", "links": ["999"]},
                {"linkname": "pubmed_pmc", "dbto": "pmc", "links": ["12345"]}
            ]}]})
        return text_response('<article><front><article-meta><article-id pub-id-type="pmid">456</article-id></article-meta></front><body><p>Wrong.</p></body></article>')

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)
    response = client.get("/api/pubmed/full-text/123")
    assert response.status_code == 502
    assert "cannot be verified" in response.json()["error"].lower()


@pytest.fixture
def authenticated_upload():
    main.app.dependency_overrides[main.require_authenticated_user] = lambda: {"id": "test-user"}
    yield
    main.app.dependency_overrides.pop(main.require_authenticated_user, None)


def test_pdf_upload_requires_a_valid_session():
    response = client.post(
        "/api/papers/upload-pdf",
        files={"file": ("paper.pdf", b"%PDF-1.7", "application/pdf")},
    )
    assert response.status_code == 401


def test_pdf_upload_rejects_non_pdf_extension_before_reading(authenticated_upload):
    response = client.post(
        "/api/papers/upload-pdf",
        files={"file": ("paper.txt", b"not a pdf", "text/plain")},
    )
    assert response.status_code == 415


def test_pdf_upload_rejects_payload_over_size_limit(authenticated_upload):
    response = client.post(
        "/api/papers/upload-pdf",
        files={"file": ("paper.pdf", b"%PDF-" + b"x" * main.MAX_PDF_BYTES, "application/pdf")},
    )
    assert response.status_code == 413


def test_trend_endpoint_rejects_blank_query():
    response = client.get("/api/intelligence/trends", params={"q": "   "})
    assert response.status_code == 400


def test_trend_endpoint_rejects_history_longer_than_thirty_years(monkeypatch):
    async def unexpected_request(*args, **kwargs):
        raise AssertionError("Invalid date ranges must be rejected before PubMed calls.")

    monkeypatch.setattr(main, "pubmed_get", unexpected_request)

    response = client.get(
        "/api/intelligence/trends",
        params={"q": "CRISPR", "start_year": 1990, "end_year": 2025},
    )
    assert response.status_code == 422
    assert "30 years" in response.json()["error"]


def test_trend_endpoint_rejects_start_year_after_end_year(monkeypatch):
    async def unexpected_request(*args, **kwargs):
        raise AssertionError("Invalid date ranges must be rejected before PubMed calls.")

    monkeypatch.setattr(main, "pubmed_get", unexpected_request)

    response = client.get(
        "/api/intelligence/trends",
        params={"q": "CRISPR", "start_year": 2024, "end_year": 2020},
    )
    assert response.status_code == 422
    assert "earlier than or equal" in response.json()["error"]


def test_health_endpoint_remains_public_and_stable():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "BioQuery API"}


@pytest.mark.parametrize(
    ("path", "function_name", "payload"),
    [
        ("/api/biological/geo", "search_geo", {"studies": [{"accession": "GSE123"}]}),
        ("/api/biological/uniprot", "search_uniprot", {"proteins": [{"accession": "P12345"}]}),
        ("/api/biological/pdb", "search_pdb", {"structures": [{"pdb_id": "1ABC"}]}),
    ],
)
def test_biological_search_reuses_cached_provider_result(monkeypatch, path, function_name, payload):
    calls = []

    async def fake_search(query, limit):
        calls.append((query, limit))
        return payload

    monkeypatch.setattr(main, function_name, fake_search)

    first = client.get(path, params={"q": "BRCA1", "limit": 5})
    second = client.get(path, params={"q": "BRCA1", "limit": 5})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json() == payload
    assert second.json() == payload
    assert calls == [("BRCA1", 5)]


def test_biological_search_cache_separates_result_limits(monkeypatch):
    calls = []

    async def fake_search(query, limit):
        calls.append(limit)
        return {"count": limit, "studies": []}

    monkeypatch.setattr(main, "search_geo", fake_search)

    first = client.get("/api/biological/geo", params={"q": "BRCA1", "limit": 5})
    second = client.get("/api/biological/geo", params={"q": "BRCA1", "limit": 10})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["count"] == 5
    assert second.json()["count"] == 10
    assert calls == [5, 10]

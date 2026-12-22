import asyncio
import sys
from pathlib import Path

import httpx
import pytest
from pydantic import ValidationError
from fastapi import HTTPException, Request
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


client = TestClient(main.app)

@pytest.fixture(autouse=True)
def authenticated_ai_test_user():
    """Provide an authenticated test identity without calling Supabase Auth."""
    main.app.dependency_overrides[main.require_authenticated_user] = (
        lambda: {"id": "test-user"}
    )
    yield
    main.app.dependency_overrides.pop(main.require_authenticated_user, None)



def make_response(*, json_data=None, text=""):
    request = httpx.Request("GET", "https://example.test")
    if json_data is not None:
        return httpx.Response(200, json=json_data, request=request)
    return httpx.Response(200, text=text, request=request)


def test_health_endpoint():
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "BioQuery API"}


def test_pubmed_search_returns_papers_and_uses_cache(monkeypatch):
    calls = []

    async def fake_pubmed_get(endpoint, params, attempts=3):
        calls.append(endpoint)
        if endpoint == "esearch.fcgi":
            assert params["sort"] == "relevance"
            return make_response(json_data={
                "esearchresult": {"count": "42", "idlist": ["12345"]}
            })
        return make_response(json_data={
            "result": {
                "12345": {
                    "title": "A test paper",
                    "authors": [{"name": "A Researcher"}],
                    "fulljournalname": "Journal of Testing",
                    "pubdate": "2026 Jan",
                }
            }
        })

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)

    first = client.get("/api/pubmed/search", params={"q": "bioquery-ci-test"})
    second = client.get("/api/pubmed/search", params={"q": "bioquery-ci-test"})

    assert first.status_code == 200
    assert first.json()["count"] == 42
    assert first.json()["papers"][0]["pmid"] == "12345"
    assert second.json() == first.json()
    assert calls == ["esearch.fcgi", "esummary.fcgi"]


def test_pubmed_paper_details(monkeypatch):
    async def fake_pubmed_get(endpoint, params, attempts=3):
        assert endpoint == "efetch.fcgi"
        assert params["id"] == "12345"
        return make_response(text="""<?xml version="1.0"?>
        <PubmedArticle>
          <MedlineCitation>
            <Article>
              <ArticleTitle>Test article title</ArticleTitle>
              <Abstract><AbstractText>Test abstract text.</AbstractText></Abstract>
              <AuthorList><Author><LastName>Researcher</LastName><Initials>AB</Initials></Author></AuthorList>
              <Journal><Title>Test Journal</Title></Journal>
              <PubDate><Year>2026</Year></PubDate>
            </Article>
          </MedlineCitation>
        </PubmedArticle>""")

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)

    response = client.get("/api/pubmed/paper/12345")

    assert response.status_code == 200
    assert response.json()["title"] == "Test article title"
    assert response.json()["abstract"] == "Test abstract text."
    assert response.json()["publication_year"] == "2026"


def test_invalid_pmid_is_rejected():
    response = client.get("/api/pubmed/paper/not-a-pmid")

    assert response.status_code == 400


def test_analyze_paper_rejects_oversized_abstract_before_ai_call(monkeypatch):
    async def unexpected_ai_call(_payload):
        raise AssertionError("AI provider must not be called for invalid input.")

    monkeypatch.setattr(main, "gemini_with_fallback", unexpected_ai_call)

    response = client.post(
        "/api/ai/analyze-paper",
        json={"title": "Test paper", "abstract": "x" * 50001},
    )

    assert response.status_code == 422


def test_research_plan_rejects_oversized_direction_before_ai_call(monkeypatch):
    async def unexpected_ai_call(_payload):
        raise AssertionError("AI provider must not be called for invalid input.")

    monkeypatch.setattr(main, "gemini_with_fallback", unexpected_ai_call)

    response = client.post(
        "/api/ai/research-plan",
        json={
            "title": "Test paper",
            "abstract": "A short abstract.",
            "direction": "x" * 5001,
        },
    )

    assert response.status_code == 422


def test_ai_rate_limit_returns_retry_after_header():
    user = {"id": "rate-limited-user"}

    async def exercise_limit():
        main.ai_request_times.pop(user["id"], None)
        try:
            for _ in range(main.AI_RATE_LIMIT_REQUESTS):
                await main.limit_ai_requests(user)

            with pytest.raises(HTTPException) as exc_info:
                await main.limit_ai_requests(user)

            assert exc_info.value.status_code == 429
            assert "Retry-After" in exc_info.value.headers
        finally:
            main.ai_request_times.pop(user["id"], None)

    asyncio.run(exercise_limit())


def test_ai_rate_limit_is_isolated_per_authenticated_user():
    first_user = {"id": "rate-limit-user-one"}
    second_user = {"id": "rate-limit-user-two"}

    async def exercise_limit():
        main.ai_request_times.pop(first_user["id"], None)
        main.ai_request_times.pop(second_user["id"], None)
        try:
            for _ in range(main.AI_RATE_LIMIT_REQUESTS):
                await main.limit_ai_requests(first_user)

            with pytest.raises(HTTPException) as exc_info:
                await main.limit_ai_requests(first_user)
            assert exc_info.value.status_code == 429

            await main.limit_ai_requests(second_user)
            assert len(main.ai_request_times[second_user["id"]]) == 1
        finally:
            main.ai_request_times.pop(first_user["id"], None)
            main.ai_request_times.pop(second_user["id"], None)

    asyncio.run(exercise_limit())


def test_protein_analysis_endpoint_returns_job_result_and_provenance(monkeypatch):
    async def fake_analysis(accession, *, ph):
        assert accession == "P04637"
        assert ph == 6.5
        return {
            "source": "UniProtKB",
            "accession": "P04637",
            "source_url": "https://www.uniprot.org/uniprotkb/P04637",
            "analysis": {
                "sequence_length": 20,
                "sequence_sha256": "b" * 64,
                "charge_ph": 6.5,
                "software": {"biopython": "1.86"},
                "warnings": [],
            },
        }

    monkeypatch.setattr(main, "analyze_uniprot_accession", fake_analysis)
    response = client.post("/api/protein/analyze", json={"accession": "p04637", "ph": 6.5})

    assert response.status_code == 200
    payload = response.json()
    assert payload["job"]["analysis_type"] == "protein_sequence"
    assert payload["job"]["dataset"]["accession"] == "P04637"
    assert payload["result"]["analysis"]["sequence_length"] == 20
    assert payload["provenance"]["status"] == "succeeded"
    assert payload["provenance"]["job_id"] == payload["job"]["job_id"]


def test_protein_analysis_endpoint_rejects_invalid_accession_before_provider_call(monkeypatch):
    async def unexpected_analysis(*_args, **_kwargs):
        raise AssertionError("provider must not be called for an invalid accession")

    monkeypatch.setattr(main, "analyze_uniprot_accession", unexpected_analysis)
    response = client.post("/api/protein/analyze", json={"accession": "not-an-accession"})

    assert response.status_code == 422


def test_protein_analysis_endpoint_maps_provider_failure_to_502(monkeypatch):
    async def failed_analysis(_accession, *, ph):
        raise main.UniProtProviderError("UniProtKB is temporarily unavailable.")

    monkeypatch.setattr(main, "analyze_uniprot_accession", failed_analysis)
    response = client.post("/api/protein/analyze", json={"accession": "P04637"})

    assert response.status_code == 502
    assert "temporarily unavailable" in response.json()["error"]



def test_geo_processed_file_discovery_endpoint(monkeypatch):
    async def fake_listing(accession):
        assert accession == "GSE12345"
        return {
            "accession": accession,
            "directory_url": "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE12345/suppl/",
            "files": [{"filename": "GSE12345_series_matrix.txt.gz", "url": "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE12345/suppl/GSE12345_series_matrix.txt.gz", "file_type": "series_matrix"}],
            "count": 1,
        }

    monkeypatch.setattr(
        "computational_engine.geo_ingestion.list_geo_processed_files",
        fake_listing,
    )
    response = client.get("/api/biological/geo/GSE12345/files")

    assert response.status_code == 200
    assert response.json()["count"] == 1
    assert response.json()["files"][0]["file_type"] == "series_matrix"


def test_geo_processed_file_discovery_rejects_invalid_accession():
    response = client.get("/api/biological/geo/not-a-geo-id/files")

    assert response.status_code == 400



def test_dataset_qc_rejects_invalid_dataset_uuid_before_database_access():
    response = client.post(
        "/api/datasets/not-a-dataset-id/qc",
        json={"dataset_version_id": "not-a-version-id"},
        headers={"Authorization": "Bearer test-token"},
    )

    assert response.status_code == 422


def test_dataset_qc_requires_version_uuid_shape():
    response = client.post(
        "/api/datasets/11111111-1111-4111-8111-111111111111/qc",
        json={
            "dataset_version_id": "short",
        },
        headers={"Authorization": "Bearer test-token"},
    )

    assert response.status_code == 422


def test_dataset_analysis_history_rejects_invalid_dataset_uuid():
    response = client.get(
        "/api/datasets/not-a-dataset-id/analysis-runs",
        headers={"Authorization": "Bearer test-token"},
    )

    assert response.status_code == 422


def test_qc_persistence_response_accepts_no_content_success():
    response = httpx.Response(
        204,
        request=httpx.Request("PATCH", "https://example.test/rest/v1/analysis_runs"),
    )

    assert main._qc_persistence_succeeded(
        response,
        operation="mark_running",
        run_id="run-123",
    ) is True


def test_dataset_qc_marks_run_failed_on_unexpected_processing_error(monkeypatch):
    import hashlib

    dataset_id = "11111111-1111-4111-8111-111111111111"
    version_id = "22222222-2222-4222-8222-222222222222"
    file_bytes = b"data"
    run_updates = []

    monkeypatch.setattr(main, "SUPABASE_URL", "https://supabase.example")
    monkeypatch.setattr(main, "SUPABASE_PUBLISHABLE_KEY", "publishable-test-key")
    monkeypatch.setattr(main, "SUPABASE_SERVICE_ROLE_KEY", "service-test-key")

    class FakeAsyncClient:
        def __init__(self, **_kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def get(self, url, **_kwargs):
            request = httpx.Request("GET", url)
            if url.endswith("/rest/v1/datasets"):
                return httpx.Response(
                    200,
                    json=[{
                        "id": dataset_id,
                        "owner_id": "test-user",
                        "source": "ncbi_geo",
                        "accession": "GSE12345",
                        "organism": "Homo sapiens",
                        "lifecycle": "available",
                        "dataset_versions": [{
                            "id": version_id,
                            "version": 1,
                            "file_format": "tsv",
                            "size_bytes": len(file_bytes),
                            "sha256": hashlib.sha256(file_bytes).hexdigest(),
                            "storage_key": f"test-user/{dataset_id}/matrix.tsv",
                            "source_url": "https://example.test/matrix.tsv",
                        }],
                    }],
                    request=request,
                )
            return httpx.Response(200, content=file_bytes, request=request)

        async def post(self, url, **_kwargs):
            return httpx.Response(
                201,
                json=[{"id": "33333333-3333-4333-8333-333333333333"}],
                request=httpx.Request("POST", url),
            )

        async def patch(self, url, *, json, **_kwargs):
            run_updates.append(json)
            return httpx.Response(
                204,
                request=httpx.Request("PATCH", url),
            )

    def fail_qc(_path):
        raise RuntimeError("unexpected parser failure")

    monkeypatch.setattr(main.httpx, "AsyncClient", FakeAsyncClient)
    monkeypatch.setattr(
        "computational_engine.geo_matrix.inspect_geo_series_matrix",
        fail_qc,
    )

    response = client.post(
        f"/api/datasets/{dataset_id}/qc",
        json={"dataset_version_id": version_id},
        headers={"Authorization": "Bearer test-token"},
    )

    assert response.status_code == 500
    assert response.json()["error"] == "Dataset QC failed unexpectedly. Please try again."
    assert len(run_updates) == 2
    assert run_updates[0]["status"] == "running"
    assert run_updates[1]["status"] == "failed"
    assert run_updates[1]["error_code"] == "INTERNAL_ERROR"
    assert run_updates[1]["error_message"] == "Unexpected internal error during dataset QC."


def test_qc_persistence_response_rejects_forbidden_write(caplog):
    response = httpx.Response(
        403,
        text="permission denied",
        request=httpx.Request("PATCH", "https://example.test/rest/v1/analysis_runs"),
    )

    assert main._qc_persistence_succeeded(
        response,
        operation="mark_failed_http",
        run_id="run-456",
    ) is False
    assert "mark_failed_http" in caplog.text
    assert "HTTP 403" in caplog.text
    assert "permission denied" not in caplog.text


def test_gemini_error_does_not_expose_provider_response_body():
    response = httpx.Response(
        400,
        json={"error": {"message": "sensitive provider detail including account metadata"}},
        request=httpx.Request("POST", "https://generativelanguage.googleapis.com/test"),
    )

    error = main.gemini_error(response, "AI analysis is temporarily unavailable.")

    assert error.status_code == 400
    assert error.detail == "AI analysis is temporarily unavailable."
    assert "sensitive provider detail" not in error.detail


def test_evidence_passage_input_is_bounded_before_analysis():
    with pytest.raises(ValidationError):
        main.EvidenceAnalysisRequest(
            title="Test",
            source_type="test",
            passages=[
                {"passage_id": "p1", "text": "x" * 150001}
            ],
        )


def test_evidence_passage_count_is_bounded_before_analysis():
    with pytest.raises(ValidationError):
        main.EvidenceAnalysisRequest(
            title="Test",
            source_type="test",
            passages=[
                {"passage_id": f"p{i}", "text": "evidence"}
                for i in range(101)
            ],
        )

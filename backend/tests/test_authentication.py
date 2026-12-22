from collections import deque
import time

import pytest
from fastapi.testclient import TestClient

import main


client = TestClient(main.app)


@pytest.mark.parametrize(
    ("path", "payload"),
    [
        (
            "/api/ai/analyze-paper",
            {"title": "Test paper", "abstract": "Test abstract."},
        ),
        (
            "/api/ai/research-plan",
            {
                "title": "Test paper",
                "abstract": "Test abstract.",
                "direction": "Explore a test research direction.",
            },
        ),
        (
            "/api/ai/analyze-evidence",
            {
                "title": "Test paper",
                "source_type": "test",
                "passages": [
                    {
                        "passage_id": "p1",
                        "section": "Abstract",
                        "text": "A test evidence passage.",
                    }
                ],
            },
        ),
        (
            "/api/protein/analyze",
            {"accession": "P04637", "ph": 7.0},
        ),
    ],
)
def test_ai_endpoints_reject_requests_without_bearer_token(path, payload):
    response = client.post(path, json=payload)

    assert response.status_code == 401
    assert response.json()["error"] == "Sign in to use BioQuery AI features."
    assert response.headers["www-authenticate"] == "Bearer"


def test_protein_analysis_enforces_authenticated_per_user_request_budget():
    user_id = "rate-limit-regression-user"
    main.ai_request_times[user_id] = deque(
        [time.monotonic()] * main.AI_RATE_LIMIT_REQUESTS
    )
    main.app.dependency_overrides[main.require_authenticated_user] = (
        lambda: {"id": user_id}
    )

    try:
        response = client.post(
            "/api/protein/analyze",
            json={"accession": "P04637", "ph": 7.0},
        )
    finally:
        main.app.dependency_overrides.pop(main.require_authenticated_user, None)
        main.ai_request_times.pop(user_id, None)

    assert response.status_code == 429
    assert response.headers["retry-after"]
    assert response.json()["error"].startswith("AI request limit reached.")



@pytest.mark.parametrize(
    "path",
    [
        "/api/datasets",
        "/api/datasets/22222222-2222-4222-8222-222222222222/download-url",
        "/api/datasets/22222222-2222-4222-8222-222222222222/analysis-runs",
    ],
)
def test_dataset_read_endpoints_reject_requests_without_bearer_token(path):
    response = client.get(path)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_dataset_qc_rejects_requests_without_bearer_token():
    response = client.post(
        "/api/datasets/22222222-2222-4222-8222-222222222222/qc",
        json={"dataset_version_id": "33333333-3333-4333-8333-333333333333"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"



@pytest.mark.parametrize(
    ("path", "method", "expected_status", "expected_table"),
    [
        ("/api/datasets", "get", 200, "datasets"),
        (
            "/api/datasets/22222222-2222-4222-8222-222222222222/download-url",
            "get",
            404,
            "datasets",
        ),
        (
            "/api/datasets/22222222-2222-4222-8222-222222222222/analysis-runs",
            "get",
            200,
            "analysis_runs",
        ),
        (
            "/api/datasets/22222222-2222-4222-8222-222222222222/qc",
            "post",
            404,
            "datasets",
        ),
    ],
)
def test_dataset_access_uses_callers_identity_and_never_escalates_to_service_role(
    monkeypatch, path, method, expected_status, expected_table
):
    caller_id = "user-b"
    dataset_id = "22222222-2222-4222-8222-222222222222"
    version_id = "33333333-3333-4333-8333-333333333333"
    calls = []

    class FakeSupabaseClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def get(self, url, *, params=None, headers=None):
            calls.append(("get", url, params, headers))
            return main.httpx.Response(200, json=[])

        async def post(self, url, *, params=None, headers=None, json=None):
            calls.append(("post", url, params, headers, json))
            return main.httpx.Response(201, json=[{"id": "unexpected"}])

    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **_kwargs: FakeSupabaseClient())
    monkeypatch.setattr(main, "SUPABASE_URL", "https://supabase.test")
    monkeypatch.setattr(main, "SUPABASE_PUBLISHABLE_KEY", "publishable-test-key")
    monkeypatch.setattr(main, "SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key")
    monkeypatch.setattr(
        main,
        "_supabase_service_headers",
        lambda **_kwargs: pytest.fail("A denied cross-user request must not use service role"),
    )
    monkeypatch.setitem(
        main.app.dependency_overrides,
        main.require_authenticated_user,
        lambda: {"id": caller_id},
    )

    try:
        if method == "post":
            response = client.post(
                path,
                headers={"Authorization": "Bearer user-b-token"},
                json={"dataset_version_id": version_id, "owner_id": "user-a"},
            )
        else:
            response = client.get(
                path,
                headers={"Authorization": "Bearer user-b-token"},
            )
    finally:
        main.app.dependency_overrides.pop(main.require_authenticated_user, None)

    assert response.status_code == expected_status
    assert len(calls) == 1
    operation, url, params, headers = calls[0]
    assert operation == "get"
    assert url == f"https://supabase.test/rest/v1/{expected_table}"
    assert headers["Authorization"] == "Bearer user-b-token"
    assert headers["apikey"] == "publishable-test-key"

    if path.endswith("/qc"):
        assert params["owner_id"] == "eq.user-b"
    if path.endswith("/analysis-runs"):
        assert params["owner_id"] == "eq.user-b"
    if path.endswith("/download-url"):
        assert not any(call[0] == "post" for call in calls)

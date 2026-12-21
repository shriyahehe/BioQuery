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

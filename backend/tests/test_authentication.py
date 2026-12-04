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
    ],
)
def test_ai_endpoints_reject_requests_without_bearer_token(path, payload):
    response = client.post(path, json=payload)

    assert response.status_code == 401
    assert response.json()["error"] == "Sign in to use BioQuery AI features."
    assert response.headers["www-authenticate"] == "Bearer"

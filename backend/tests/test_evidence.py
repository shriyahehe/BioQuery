import sys
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main
from evidence import validate_evidence_citations

client = TestClient(main.app)


def test_citation_validator_rejects_unknown_and_missing_passage_ids():
    passages = [{"passage_id": "PMC1-P1", "text": "A supported passage."}]
    analysis = {
        "overall_summary": "Summary",
        "claims": [
            {
                "category": "finding",
                "statement": "Supported claim",
                "evidence_passage_ids": ["PMC1-P1"],
                "reasoning": "Directly stated",
            },
            {
                "category": "finding",
                "statement": "Fabricated citation",
                "evidence_passage_ids": ["PMC1-P99"],
                "reasoning": "Not supported",
            },
            {
                "category": "interpretation",
                "statement": "No citation",
                "evidence_passage_ids": [],
                "reasoning": "Unsupported",
            },
        ],
    }

    result = validate_evidence_citations(analysis, passages)

    assert len(result["claims"]) == 1
    assert result["claims"][0]["citation_status"] == "verified"
    assert result["citation_validation"]["accepted_claims"] == 1
    assert result["citation_validation"]["rejected_claims"] == 2
    assert result["citation_validation"]["status"] == "partial"


def test_evidence_analysis_endpoint_returns_only_verified_citations(monkeypatch):
    model_output = {
        "overall_summary": "The passage reports increased expression.",
        "research_question": "Does expression change?",
        "methods_summary": "Not specified in the supplied passage.",
        "claims": [
            {
                "category": "finding",
                "statement": "Expression increased.",
                "evidence_passage_ids": ["PMC123-P1"],
                "reasoning": "The passage explicitly reports this result.",
            },
            {
                "category": "finding",
                "statement": "A fabricated claim.",
                "evidence_passage_ids": ["PMC123-P999"],
                "reasoning": "No source support.",
            },
        ],
    }
    request = httpx.Request("POST", "https://example.test")
    fake_response = httpx.Response(
        200,
        json={"candidates": [{"content": {"parts": [{"text": __import__("json").dumps(model_output)}]}}]},
        request=request,
    )

    async def fake_gemini(_payload):
        return fake_response

    monkeypatch.setattr(main, "gemini_with_fallback", fake_gemini)
    result = client.post(
        "/api/ai/analyze-evidence",
        json={
            "title": "Example paper",
            "source_type": "pmc_full_text",
            "source_id": "PMC123",
            "passages": [
                {
                    "passage_id": "PMC123-P1",
                    "section": "Results",
                    "text": "Expression increased.",
                }
            ],
        },
    )

    assert result.status_code == 200
    data = result.json()
    assert len(data["claims"]) == 1
    assert data["claims"][0]["evidence_passage_ids"] == ["PMC123-P1"]
    assert data["citation_validation"]["rejected_claims"] == 1
    assert data["source"]["source_id"] == "PMC123"


def test_evidence_analysis_rejects_duplicate_passage_ids():
    result = client.post(
        "/api/ai/analyze-evidence",
        json={
            "title": "Example paper",
            "source_type": "uploaded_pdf",
            "passages": [
                {"passage_id": "PDF-P1", "text": "First passage"},
                {"passage_id": "PDF-P1", "text": "Duplicate passage"},
            ],
        },
    )

    assert result.status_code == 422
    assert "unique" in result.json()["error"].lower()


def test_evidence_analysis_rejects_source_text_over_limit():
    result = client.post(
        "/api/ai/analyze-evidence",
        json={
            "title": "Example paper",
            "source_type": "uploaded_pdf",
            "passages": [
                {"passage_id": "PDF-P1", "text": "x" * 150001},
            ],
        },
    )

    assert result.status_code == 413


def test_evidence_analysis_accepts_more_than_80_passages(monkeypatch):
    model_output = {
        "overall_summary": "Analysis based on the supplied passages.",
        "research_question": "What does the paper report?",
        "methods_summary": "Not specified.",
        "claims": [],
    }
    request = httpx.Request("POST", "https://example.test")
    fake_response = httpx.Response(
        200,
        json={"candidates": [{"content": {"parts": [{"text": __import__("json").dumps(model_output)}]}}]},
        request=request,
    )

    async def fake_gemini(_payload):
        return fake_response

    monkeypatch.setattr(main, "gemini_with_fallback", fake_gemini)
    passages = [
        {"passage_id": f"PMC123-P{index}", "section": "Results", "text": f"Passage {index}."}
        for index in range(1, 82)
    ]
    result = client.post(
        "/api/ai/analyze-evidence",
        json={
            "title": "Long example paper",
            "source_type": "pmc_full_text",
            "source_id": "PMC123",
            "passages": passages,
        },
    )

    assert result.status_code == 200
    assert result.json()["source"]["passage_count"] == 81

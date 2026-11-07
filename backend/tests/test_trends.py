import sys
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main
from trends import analyse_publication_trend


client = TestClient(main.app)


def test_trend_analysis_fills_missing_years_and_forecasts():
    result = analyse_publication_trend([
        {"year": 2020, "count": 100},
        {"year": 2022, "count": 160},
        {"year": 2021, "count": 130},
    ], forecast_years=2)

    assert result["history"] == [
        {"year": 2020, "count": 100},
        {"year": 2021, "count": 130},
        {"year": 2022, "count": 160},
    ]
    assert len(result["forecast"]) == 2
    assert result["forecast"][0]["year"] == 2023
    assert result["metrics"]["direction"] == "growing"


def test_trend_analysis_rejects_short_history():
    with pytest.raises(ValueError, match="three annual observations"):
        analyse_publication_trend([{"year": 2024, "count": 2}], 2)


def test_trend_analysis_rejects_duplicate_years():
    with pytest.raises(ValueError, match="unique years"):
        analyse_publication_trend([
            {"year": 2022, "count": 10},
            {"year": 2022, "count": 12},
            {"year": 2023, "count": 15},
        ])


def test_publication_trend_endpoint_counts_each_year(monkeypatch):
    calls = []

    async def fake_pubmed_get(endpoint, params, attempts=3):
        calls.append(params["term"])
        year = int(params["term"].split("AND ")[-1].split("[")[0])
        request = httpx.Request("GET", "https://example.test")
        return httpx.Response(
            200,
            json={"esearchresult": {"count": str((year - 2018) * 10)}},
            request=request,
        )

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)
    main.response_cache.clear()

    response = client.get("/api/intelligence/trends", params={
        "q": "trend-endpoint-test",
        "start_year": 2020,
        "end_year": 2022,
        "forecast_years": 2,
    })

    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "PubMed E-utilities"
    assert data["history"] == [
        {"year": 2020, "count": 20},
        {"year": 2021, "count": 30},
        {"year": 2022, "count": 40},
    ]
    assert len(data["forecast"]) == 2
    assert len(calls) == 3


def test_publication_trend_endpoint_rejects_incomplete_year(monkeypatch):
    response = client.get("/api/intelligence/trends", params={
        "q": "CRISPR",
        "start_year": 2020,
        "end_year": 2100,
    })

    assert response.status_code == 422

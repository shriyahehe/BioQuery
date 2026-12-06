"""Unit tests for normalized public biological-data provider responses."""
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import biological_data
import main

client = TestClient(main.app)


@pytest.mark.parametrize("value", ["", "   "])
def test_provider_queries_reject_blank_input(value):
    with pytest.raises(ValueError, match="query"):
        biological_data._nonempty(value, "query")


def test_provider_query_length_is_bounded():
    with pytest.raises(ValueError, match="200"):
        biological_data._nonempty("x" * 201, "query")


@pytest.mark.parametrize("value", [0, -1, True, 1.5])
def test_result_limit_rejects_invalid_values(value):
    with pytest.raises(ValueError, match="limit"):
        biological_data._bounded_limit(value)


def test_result_limit_is_capped():
    assert biological_data._bounded_limit(1000) == biological_data.MAX_RESULTS


@pytest.mark.asyncio
async def test_geo_search_normalizes_study_metadata(monkeypatch):
    responses = [
        {"esearchresult": {"idlist": ["123"]}},
        {"result": {"123": {
            "accession": "GSE12345",
            "title": "Example expression study",
            "summary": "A study summary",
            "taxon": "Homo sapiens",
            "gdstype": "Expression profiling by high throughput sequencing",
            "n_samples": 12,
            "pdat": "2026/01/01",
        }}},
    ]

    async def fake_get_json(url, params=None):
        return responses.pop(0)

    monkeypatch.setattr(biological_data, "_get_json", fake_get_json)
    result = await biological_data.search_geo("breast cancer", 5)

    assert result["count"] == 1
    study = result["studies"][0]
    assert study["accession"] == "GSE12345"
    assert study["organism"] == "Homo sapiens"
    assert study["source"] == "NCBI GEO"
    assert study["source_url"].endswith("GSE12345")


@pytest.mark.asyncio
async def test_geo_search_handles_no_results(monkeypatch):
    async def fake_get_json(url, params=None):
        return {"esearchresult": {"idlist": []}}

    monkeypatch.setattr(biological_data, "_get_json", fake_get_json)
    result = await biological_data.search_geo("no matching experiment")

    assert result["count"] == 0
    assert result["studies"] == []


@pytest.mark.asyncio
async def test_uniprot_search_normalizes_protein_metadata(monkeypatch):
    async def fake_get_json(url, params=None):
        return {"results": [{
            "primaryAccession": "P04637",
            "uniProtkbId": "P53_HUMAN",
            "proteinDescription": {
                "recommendedName": {"fullName": {"value": "Cellular tumor antigen p53"}}
            },
            "organism": {"scientificName": "Homo sapiens"},
            "genes": [{"geneName": {"value": "TP53"}}],
            "comments": [{
                "commentType": "FUNCTION",
                "texts": [{"value": "Acts as a tumor suppressor."}],
            }],
        }]}

    monkeypatch.setattr(biological_data, "_get_json", fake_get_json)
    result = await biological_data.search_uniprot("TP53", 5)

    assert result["count"] == 1
    protein = result["proteins"][0]
    assert protein["accession"] == "P04637"
    assert protein["genes"] == ["TP53"]
    assert protein["source"] == "UniProtKB"


@pytest.mark.asyncio
async def test_pdb_search_normalizes_structure_metadata(monkeypatch):
    class FakeResponse:
        status_code = 200
        def raise_for_status(self):
            pass
        def json(self):
            return {"result_set": [{"identifier": "1TUP"}]}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def post(self, *args, **kwargs):
            return FakeResponse()

    async def fake_get_json(url, params=None):
        return {
            "struct": {"title": "Complex of p53 with DNA"},
            "exptl": [{"method": "X-RAY DIFFRACTION"}],
        }

    monkeypatch.setattr(biological_data.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(biological_data, "_get_json", fake_get_json)
    result = await biological_data.search_pdb("p53", 5)

    assert result["count"] == 1
    assert result["structures"][0]["pdb_id"] == "1TUP"
    assert result["structures"][0]["experimental_methods"] == ["X-RAY DIFFRACTION"]


@pytest.mark.parametrize(
    "path",
    [
        "/api/biological/geo?q=breast+cancer",
        "/api/biological/uniprot?q=TP53",
        "/api/biological/pdb?q=p53",
    ],
)
def test_biological_routes_call_provider_clients(monkeypatch, path):
    async def fake_provider(query, limit):
        if "geo" in path:
            return {"count": 0, "studies": [], "source": "NCBI GEO", "query": query}
        if "uniprot" in path:
            return {"count": 0, "proteins": [], "source": "UniProtKB", "query": query}
        return {"count": 0, "structures": [], "source": "RCSB PDB", "query": query}

    if "geo" in path:
        monkeypatch.setattr(main, "search_geo", fake_provider)
    elif "uniprot" in path:
        monkeypatch.setattr(main, "search_uniprot", fake_provider)
    else:
        monkeypatch.setattr(main, "search_pdb", fake_provider)

    response = client.get(path)
    assert response.status_code == 200
    assert response.json()["count"] == 0


@pytest.mark.parametrize(
    "path",
    [
        "/api/biological/geo?q=",
        "/api/biological/uniprot?q=",
        "/api/biological/pdb?q=",
        "/api/biological/geo?q=test&limit=0",
    ],
)
def test_biological_routes_validate_query_and_limit(path):
    response = client.get(path)
    assert response.status_code == 422


def test_pdb_structure_detail_route_returns_metadata(monkeypatch):
    async def fake_metadata(pdb_id):
        assert pdb_id == "1TUP"
        return {
            "pdb_id": "1TUP",
            "title": "Example structure",
            "experimental_methods": ["X-RAY DIFFRACTION"],
            "resolution_angstrom": 2.1,
            "polymer_entities": [],
            "source": "RCSB PDB",
        }

    monkeypatch.setattr(main, "get_structure_metadata", fake_metadata)
    response = client.get("/api/biological/pdb/1tup")

    assert response.status_code == 200
    assert response.json()["pdb_id"] == "1TUP"
    assert response.json()["resolution_angstrom"] == 2.1


def test_pdb_structure_detail_route_rejects_invalid_identifier():
    response = client.get("/api/biological/pdb/not-a-pdb-id")
    assert response.status_code == 400

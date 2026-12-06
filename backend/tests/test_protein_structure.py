"""Tests for RCSB PDB structure metadata retrieval."""
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from computational_engine.common.contracts import ContractError
from computational_engine.protein import structure


@pytest.mark.parametrize("pdb_id", ["", "abc", "1ABCDEF", "X123", "1A!C", None])
@pytest.mark.asyncio
async def test_invalid_pdb_id_is_rejected_before_network(pdb_id):
    with pytest.raises(ContractError):
        await structure.get_structure_metadata(pdb_id)


@pytest.mark.asyncio
async def test_structure_metadata_normalizes_entry_and_polymer_entities(monkeypatch):
    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

    calls = []

    async def fake_get_json(client, url):
        calls.append(url)
        if "/core/entry/" in url:
            return {
                "struct": {"title": "Crystal structure of a p53-DNA complex"},
                "exptl": [{"method": "X-RAY DIFFRACTION"}],
                "rcsb_entry_info": {"resolution_combined": [2.1]},
                "rcsb_accession_info": {
                    "deposit_date": "1993-02-18",
                    "initial_release_date": "1993-04-15",
                },
                "rcsb_entry_container_identifiers": {"polymer_entity_ids": ["1", "2"]},
            }
        if url.endswith("/1"):
            return {
                "entity_poly": {
                    "type": "polypeptide(L)",
                    "pdbx_seq_one_letter_code_can": "MEEPQSDPSV",
                },
                "rcsb_polymer_entity": {"pdbx_description": "Cellular tumor antigen p53"},
                "rcsb_polymer_entity_container_identifiers": {"auth_asym_ids": ["A", "B"]},
                "rcsb_entity_source_organism": [{"ncbi_scientific_name": "Homo sapiens"}],
            }
        return {
            "entity_poly": {"type": "polypeptide(L)", "pdbx_seq_one_letter_code_can": "ACDE"},
            "rcsb_polymer_entity": {"pdbx_description": "DNA-binding domain partner"},
            "rcsb_polymer_entity_container_identifiers": {"auth_asym_ids": ["C"]},
            "rcsb_entity_source_organism": [],
        }

    monkeypatch.setattr(structure.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(structure, "_get_json", fake_get_json)
    result = await structure.get_structure_metadata("1tup")

    assert result["pdb_id"] == "1TUP"
    assert result["resolution_angstrom"] == 2.1
    assert result["experimental_methods"] == ["X-RAY DIFFRACTION"]
    assert result["polymer_entity_count"] == 2
    assert result["polymer_entities"][0]["sequence_length"] == 10
    assert result["polymer_entities"][0]["author_chain_ids"] == ["A", "B"]
    assert result["polymer_entities"][0]["organisms"] == ["Homo sapiens"]
    assert result["source_url"].endswith("/1TUP")
    assert len(calls) == 3


@pytest.mark.asyncio
async def test_missing_resolution_and_failed_entity_are_handled(monkeypatch):
    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            return None

    async def fake_get_json(client, url):
        if "/core/entry/" in url:
            return {
                "struct": {"title": "NMR structure"},
                "exptl": [{"method": "SOLUTION NMR"}],
                "rcsb_entry_info": {"resolution_combined": []},
                "rcsb_entry_container_identifiers": {"polymer_entity_ids": ["1"]},
            }
        raise structure.RCSBProviderError("entity unavailable")

    monkeypatch.setattr(structure.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(structure, "_get_json", fake_get_json)
    result = await structure.get_structure_metadata("2ABC")

    assert result["resolution_angstrom"] is None
    assert result["polymer_entities"] == []
    assert result["experimental_methods"] == ["SOLUTION NMR"]


def test_resolution_ignores_invalid_values():
    assert structure._positive_resolution({"rcsb_entry_info": {"resolution_combined": [0, "2.0", None]}}) is None

"""Tests for protein-analysis provenance manifest adapters."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from computational_engine.protein.provenance import uniprot_analysis_to_manifest


@pytest.fixture
def uniprot_result():
    return {
        "source": "UniProtKB",
        "accession": "P04637",
        "source_url": "https://www.uniprot.org/uniprotkb/P04637",
        "analysis": {
            "sequence_length": 20,
            "sequence_sha256": "a" * 64,
            "charge_ph": 7.0,
            "software": {"biopython": "1.86"},
            "warnings": ["Sequence-derived estimates only."],
        },
    }


def test_adapter_creates_completed_manifest_with_sequence_fingerprint(uniprot_result):
    manifest = uniprot_analysis_to_manifest(
        uniprot_result,
        job_id="protein-job-001",
        pipeline_version="0.2.0",
    )
    payload = manifest.to_dict()

    assert payload["job_id"] == "protein-job-001"
    assert payload["pipeline_name"] == "protein_sequence_analysis"
    assert payload["pipeline_version"] == "0.2.0"
    assert payload["status"] == "succeeded"
    assert payload["finished_at"] is not None
    assert payload["parameters"]["accession"] == "P04637"
    assert payload["parameters"]["charge_ph"] == 7.0
    assert payload["inputs"][0]["sha256"] == "a" * 64
    # Canonical amino-acid sequences are ASCII, so residues equal input bytes.
    assert payload["inputs"][0]["size_bytes"] == 20
    assert payload["software_versions"] == {"biopython": "1.86"}
    assert payload["warnings"] == ["Sequence-derived estimates only."]
    assert manifest.to_json()


@pytest.mark.parametrize(
    ("mutation", "message"),
    [
        (lambda data: data.update(source="Other"), "source must be UniProtKB"),
        (lambda data: data.update(accession=""), "accession"),
        (lambda data: data.update(source_url="http://example.org"), "HTTPS"),
        (lambda data: data["analysis"].update(sequence_length=True), "sequence_length"),
        (lambda data: data["analysis"].update(sequence_sha256="not-a-hash"), "SHA-256"),
        (lambda data: data["analysis"].update(charge_ph=float("nan")), "charge_ph"),
        (lambda data: data["analysis"].update(software={}), "software"),
        (lambda data: data["analysis"].update(warnings=[""]), "warnings"),
    ],
)
def test_adapter_rejects_invalid_result_metadata(uniprot_result, mutation, message):
    mutation(uniprot_result)
    with pytest.raises(ValueError, match=message):
        uniprot_analysis_to_manifest(uniprot_result, job_id="protein-job-002")


def test_adapter_rejects_missing_job_identity(uniprot_result):
    with pytest.raises(ValueError, match="job_id"):
        uniprot_analysis_to_manifest(uniprot_result, job_id=" ")

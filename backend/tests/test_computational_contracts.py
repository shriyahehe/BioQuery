"""Tests for portable BioQuery computational-engine contracts."""
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from computational_engine.common.contracts import (
    AnalysisJob,
    AnalysisType,
    ContractError,
    DatasetReference,
    DatasetSource,
    ResourceRequirements,
)
from computational_engine.common.provenance import (
    InputFingerprint,
    ProvenanceManifest,
    sha256_file,
)
from computational_engine.common.validation import (
    validate_file,
    validate_resource_requirements,
)


def test_geo_differential_expression_job_round_trips_json():
    job = AnalysisJob(
        analysis_type=AnalysisType.DIFFERENTIAL_EXPRESSION,
        dataset=DatasetReference(DatasetSource.NCBI_GEO, "gse12345"),
        parameters={"control_group": "control", "treatment_group": "treated", "alpha": 0.05},
    )
    restored = AnalysisJob.from_json(job.to_json())
    assert restored.to_dict() == job.to_dict()
    assert restored.dataset.accession == "GSE12345"


def test_protein_jobs_require_matching_repository():
    with pytest.raises(ContractError, match="requires uniprot"):
        AnalysisJob(
            analysis_type=AnalysisType.PROTEIN_SEQUENCE,
            dataset=DatasetReference(DatasetSource.RCSB_PDB, "1TUP"),
        )


@pytest.mark.parametrize("source,accession", [
    (DatasetSource.NCBI_GEO, "GSE123"),
    (DatasetSource.UNIPROT, "P04637"),
    (DatasetSource.RCSB_PDB, "1TUP"),
])
def test_valid_accessions_are_normalized(source, accession):
    reference = DatasetReference(source, accession.lower())
    assert reference.accession == accession.upper()


@pytest.mark.parametrize("source,accession", [
    (DatasetSource.NCBI_GEO, "GSE-123"),
    (DatasetSource.UNIPROT, "not-a-protein"),
    (DatasetSource.RCSB_PDB, "12345"),
])
def test_invalid_accessions_are_rejected(source, accession):
    with pytest.raises(ContractError):
        DatasetReference(source, accession)


def test_job_rejects_non_json_parameters():
    with pytest.raises(ContractError, match="JSON-serializable"):
        AnalysisJob(
            analysis_type=AnalysisType.PROTEIN_SEQUENCE,
            dataset=DatasetReference(DatasetSource.UNIPROT, "P04637"),
            parameters={"bad": object()},
        )


def test_job_rejects_naive_timestamp():
    with pytest.raises(ContractError, match="timezone-aware"):
        AnalysisJob(
            analysis_type=AnalysisType.PROTEIN_SEQUENCE,
            dataset=DatasetReference(DatasetSource.UNIPROT, "P04637"),
            created_at=datetime(2026, 1, 1),
        )


def test_job_rejects_nan_parameters():
    with pytest.raises(ContractError, match="finite"):
        AnalysisJob(
            analysis_type=AnalysisType.PROTEIN_SEQUENCE,
            dataset=DatasetReference(DatasetSource.UNIPROT, "P04637"),
            parameters={"threshold": float("nan")},
        )


@pytest.mark.parametrize("kwargs", [
    {"cpu_cores": 1.5, "memory_gib": 2, "disk_gib": 2},
    {"cpu_cores": 1, "memory_gib": float("nan"), "disk_gib": 2},
    {"cpu_cores": 1, "memory_gib": 2, "disk_gib": float("inf")},
])
def test_resource_requirements_reject_invalid_numbers(kwargs):
    with pytest.raises(ContractError):
        ResourceRequirements(**kwargs)


def test_resource_validation_rejects_worker_overcommit():
    with pytest.raises(ContractError, match="memory"):
        validate_resource_requirements(
            ResourceRequirements(cpu_cores=2, memory_gib=8, disk_gib=5),
            available_cpu_cores=4,
            available_memory_gib=4,
            available_disk_gib=20,
        )


def test_validate_file_checks_suffix_and_size(tmp_path):
    source = tmp_path / "counts.csv"
    source.write_text("gene,sample\nTP53,10\n", encoding="utf-8")
    assert validate_file(source, allowed_suffixes={".csv"}, max_size_bytes=100) == source.resolve()
    with pytest.raises(ContractError, match="extension"):
        validate_file(source, allowed_suffixes={".tsv"})
    with pytest.raises(ContractError, match="maximum size"):
        validate_file(source, max_size_bytes=2)


def test_sha256_is_streaming_and_correct(tmp_path):
    source = tmp_path / "input.txt"
    source.write_bytes(b"BioQuery")
    assert sha256_file(source, chunk_size=2) == hashlib.sha256(b"BioQuery").hexdigest()


def test_provenance_manifest_records_versions_and_final_status():
    manifest = ProvenanceManifest(
        job_id="job-test",
        pipeline_name="protein_sequence",
        pipeline_version="0.1.0",
        parameters={"length_min": 10},
        software_versions={"python": "3.13.18", "biopython": "1.85"},
        inputs=[InputFingerprint("sequence.fasta", "a" * 64, 1024, "UniProtKB")],
    )
    manifest.finish("succeeded")
    payload = json.loads(manifest.to_json())
    assert payload["status"] == "succeeded"
    assert payload["software_versions"]["biopython"] == "1.85"
    assert payload["inputs"][0]["logical_name"] == "sequence.fasta"
    assert payload["finished_at"] is not None


def test_provenance_manifest_cannot_be_finalized_twice():
    manifest = ProvenanceManifest("job-test", "pipeline", "0.1.0", {})
    manifest.finish("failed", warning="test failure")
    with pytest.raises(ValueError, match="already"):
        manifest.finish("succeeded")



def test_geo_dataset_qc_job_round_trips_json_with_pinned_version():
    job = AnalysisJob(
        analysis_type=AnalysisType.DATASET_QC,
        dataset=DatasetReference(
            DatasetSource.NCBI_GEO,
            "GSE12345",
            dataset_id="11111111-1111-4111-8111-111111111111",
            dataset_version_id="22222222-2222-4222-8222-222222222222",
        ),
        parameters={"check_missingness": True},
    )

    restored = AnalysisJob.from_json(job.to_json())

    assert restored.to_dict() == job.to_dict()
    assert restored.analysis_type == AnalysisType.DATASET_QC
    assert restored.dataset.source == DatasetSource.NCBI_GEO
    assert restored.dataset.dataset_id == job.dataset.dataset_id
    assert restored.dataset.dataset_version_id == job.dataset.dataset_version_id


def test_dataset_qc_requires_registered_dataset_version():
    with pytest.raises(ContractError, match="registered dataset_id"):
        AnalysisJob(
            analysis_type=AnalysisType.DATASET_QC,
            dataset=DatasetReference(DatasetSource.NCBI_GEO, "GSE12345"),
        )


def test_dataset_reference_requires_both_registered_ids():
    with pytest.raises(ContractError, match="provided together"):
        DatasetReference(
            DatasetSource.NCBI_GEO,
            "GSE12345",
            dataset_id="11111111-1111-4111-8111-111111111111",
        )


def test_dataset_reference_rejects_invalid_registered_uuid():
    with pytest.raises(ContractError, match="valid UUID"):
        DatasetReference(
            DatasetSource.NCBI_GEO,
            "GSE12345",
            dataset_id="not-a-uuid",
            dataset_version_id="22222222-2222-4222-8222-222222222222",
        )


def test_dataset_qc_requires_geo_repository():
    with pytest.raises(ContractError, match="requires ncbi_geo"):
        AnalysisJob(
            analysis_type=AnalysisType.DATASET_QC,
            dataset=DatasetReference(
                DatasetSource.UNIPROT,
                "P04637",
                dataset_id="11111111-1111-4111-8111-111111111111",
                dataset_version_id="22222222-2222-4222-8222-222222222222",
            ),
        )

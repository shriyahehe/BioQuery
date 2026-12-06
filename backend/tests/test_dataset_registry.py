from datetime import datetime, timezone

import pytest

from computational_engine.common.contracts import ContractError, DatasetSource
from computational_engine.common.dataset_registry import (
    DatasetLifecycle,
    DatasetRecord,
    DatasetVersion,
    DatasetVisibility,
)


SHA = "a" * 64


def test_dataset_record_normalizes_accession_and_defaults_to_private():
    record = DatasetRecord(source=DatasetSource.NCBI_GEO, accession="gse12345", title="  Study  ")

    assert record.accession == "GSE12345"
    assert record.title == "Study"
    assert record.visibility is DatasetVisibility.PRIVATE
    assert record.lifecycle is DatasetLifecycle.DISCOVERED
    assert record.latest_version is None


def test_dataset_version_normalizes_format_and_digest():
    version = DatasetVersion(
        version=1,
        file_format="CSV.GZ",
        size_bytes=42,
        sha256=SHA.upper(),
        storage_key="datasets/user-1/GSE12345/v1/matrix.csv.gz",
        source_url="https://ftp.ncbi.nlm.nih.gov/geo/example.csv.gz",
    )

    assert version.file_format == "csv.gz"
    assert version.sha256 == SHA


@pytest.mark.parametrize(
    "kwargs",
    [
        {"version": 0, "file_format": "csv", "size_bytes": 1, "sha256": SHA},
        {"version": 1, "file_format": "../csv", "size_bytes": 1, "sha256": SHA},
        {"version": 1, "file_format": "csv", "size_bytes": -1, "sha256": SHA},
        {"version": 1, "file_format": "csv", "size_bytes": 1, "sha256": "bad"},
        {"version": 1, "file_format": "csv", "size_bytes": 1, "sha256": SHA, "storage_key": "../escape"},
        {"version": 1, "file_format": "csv", "size_bytes": 1, "sha256": SHA, "source_url": "http://example.com/file"},
    ],
)
def test_dataset_version_rejects_invalid_metadata(kwargs):
    with pytest.raises(ContractError):
        DatasetVersion(**kwargs)


def test_dataset_record_rejects_duplicate_version_numbers():
    version = DatasetVersion(version=1, file_format="csv", size_bytes=1, sha256=SHA)
    with pytest.raises(ContractError, match="unique version"):
        DatasetRecord(
            source=DatasetSource.NCBI_GEO,
            accession="GSE12345",
            title="Study",
            versions=(version, version),
        )


def test_dataset_record_rejects_invalid_accession_and_naive_timestamp():
    with pytest.raises(ContractError):
        DatasetRecord(source=DatasetSource.NCBI_GEO, accession="not-a-geo-id", title="Study")
    with pytest.raises(ContractError, match="timezone-aware"):
        DatasetRecord(
            source=DatasetSource.NCBI_GEO,
            accession="GSE12345",
            title="Study",
            created_at=datetime(2026, 1, 1),
        )


def test_latest_version_returns_highest_version():
    older = DatasetVersion(version=1, file_format="tsv", size_bytes=1, sha256=SHA)
    newer = DatasetVersion(version=2, file_format="tsv", size_bytes=2, sha256=SHA)
    record = DatasetRecord(
        source=DatasetSource.NCBI_GEO,
        accession="GSE12345",
        title="Study",
        versions=(older, newer),
    )

    assert record.latest_version is newer

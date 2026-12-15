"""Portable, JSON-serializable contracts for BioQuery analysis jobs.

This module uses only the Python standard library so the same contracts can be
used by the API, Kaggle/Colab notebooks, and future containerized workers.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from enum import Enum
import json
import math
import re
from typing import Any
from uuid import UUID, uuid4


class ContractError(ValueError):
    """Raised when a job or dataset contract is invalid."""


class DatasetSource(str, Enum):
    NCBI_GEO = "ncbi_geo"
    UNIPROT = "uniprot"
    RCSB_PDB = "rcsb_pdb"


class AnalysisType(str, Enum):
    DATASET_QC = "dataset_qc"
    DIFFERENTIAL_EXPRESSION = "differential_expression"
    PROTEIN_SEQUENCE = "protein_sequence"
    PROTEIN_STRUCTURE = "protein_structure"


class JobStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"


_ACCESSION_PATTERNS = {
    DatasetSource.NCBI_GEO: re.compile(r"^(?:GSE|GSM|GPL|GDS)\d+$", re.IGNORECASE),
    DatasetSource.UNIPROT: re.compile(
        r"^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$",
        re.IGNORECASE,
    ),
    DatasetSource.RCSB_PDB: re.compile(r"^[0-9][A-Z0-9]{3}$", re.IGNORECASE),
}

_ANALYSIS_SOURCE = {
    AnalysisType.DATASET_QC: DatasetSource.NCBI_GEO,
    AnalysisType.DIFFERENTIAL_EXPRESSION: DatasetSource.NCBI_GEO,
    AnalysisType.PROTEIN_SEQUENCE: DatasetSource.UNIPROT,
    AnalysisType.PROTEIN_STRUCTURE: DatasetSource.RCSB_PDB,
}


def _validate_json_value(value: Any, path: str = "parameters") -> None:
    try:
        json.dumps(value, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise ContractError(f"{path} must contain finite JSON-serializable values only") from exc


@dataclass(frozen=True)
class DatasetReference:
    source: DatasetSource
    accession: str
    source_url: str | None = None
    organism: str | None = None
    dataset_id: str | None = None
    dataset_version_id: str | None = None

    def __post_init__(self) -> None:
        try:
            source = DatasetSource(self.source)
        except ValueError as exc:
            raise ContractError(f"Unsupported dataset source: {self.source}") from exc
        accession = self.accession.strip() if isinstance(self.accession, str) else ""
        if not accession or not _ACCESSION_PATTERNS[source].fullmatch(accession):
            raise ContractError(f"Invalid {source.value} accession: {self.accession!r}")
        object.__setattr__(self, "source", source)
        object.__setattr__(self, "accession", accession.upper())
        if self.source_url is not None and not self.source_url.startswith(("https://", "http://")):
            raise ContractError("source_url must be an HTTP(S) URL")
        if self.organism is not None and not self.organism.strip():
            raise ContractError("organism must be omitted or a non-empty string")

        for field_name in ("dataset_id", "dataset_version_id"):
            value = getattr(self, field_name)
            if value is not None:
                if not isinstance(value, str):
                    raise ContractError(f"{field_name} must be a UUID string")
                try:
                    normalized = str(UUID(value))
                except (ValueError, AttributeError) as exc:
                    raise ContractError(f"{field_name} must be a valid UUID") from exc
                object.__setattr__(self, field_name, normalized)

        if (self.dataset_id is None) != (self.dataset_version_id is None):
            raise ContractError(
                "dataset_id and dataset_version_id must be provided together"
            )


@dataclass(frozen=True)
class ResourceRequirements:
    cpu_cores: int = 2
    memory_gib: float = 4.0
    disk_gib: float = 5.0

    def __post_init__(self) -> None:
        if isinstance(self.cpu_cores, bool) or not isinstance(self.cpu_cores, int) or self.cpu_cores < 1:
            raise ContractError("cpu_cores must be a positive integer")
        if (
            isinstance(self.memory_gib, bool)
            or isinstance(self.disk_gib, bool)
            or not isinstance(self.memory_gib, (int, float))
            or not isinstance(self.disk_gib, (int, float))
            or not math.isfinite(self.memory_gib)
            or not math.isfinite(self.disk_gib)
            or self.memory_gib <= 0
            or self.disk_gib <= 0
        ):
            raise ContractError("memory_gib and disk_gib must be finite positive numbers")


@dataclass(frozen=True)
class AnalysisJob:
    analysis_type: AnalysisType
    dataset: DatasetReference
    parameters: dict[str, Any] = field(default_factory=dict)
    resources: ResourceRequirements = field(default_factory=ResourceRequirements)
    job_id: str = field(default_factory=lambda: str(uuid4()))
    schema_version: str = "1.0"
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def __post_init__(self) -> None:
        try:
            analysis_type = AnalysisType(self.analysis_type)
        except ValueError as exc:
            raise ContractError(f"Unsupported analysis type: {self.analysis_type}") from exc
        if not isinstance(self.dataset, DatasetReference):
            raise ContractError("dataset must be a DatasetReference")
        expected_source = _ANALYSIS_SOURCE[analysis_type]
        if self.dataset.source != expected_source:
            raise ContractError(
                f"{analysis_type.value} requires {expected_source.value} data, "
                f"not {self.dataset.source.value}"
            )
        if analysis_type == AnalysisType.DATASET_QC:
            if not self.dataset.dataset_id or not self.dataset.dataset_version_id:
                raise ContractError(
                    "dataset_qc requires registered dataset_id and dataset_version_id"
                )
        if not self.job_id.strip():
            raise ContractError("job_id must not be empty")
        if self.schema_version != "1.0":
            raise ContractError(f"Unsupported job schema version: {self.schema_version}")
        if not isinstance(self.parameters, dict):
            raise ContractError("parameters must be a dictionary")
        _validate_json_value(self.parameters)
        if not isinstance(self.resources, ResourceRequirements):
            raise ContractError("resources must be ResourceRequirements")
        if self.created_at.tzinfo is None:
            raise ContractError("created_at must be timezone-aware")
        object.__setattr__(self, "analysis_type", analysis_type)

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-compatible representation suitable for API transport."""
        return {
            "schema_version": self.schema_version,
            "job_id": self.job_id,
            "analysis_type": self.analysis_type.value,
            "dataset": {
                "source": self.dataset.source.value,
                "accession": self.dataset.accession,
                "source_url": self.dataset.source_url,
                "organism": self.dataset.organism,
                "dataset_id": self.dataset.dataset_id,
                "dataset_version_id": self.dataset.dataset_version_id,
            },
            "parameters": self.parameters,
            "resources": asdict(self.resources),
            "created_at": self.created_at.astimezone(timezone.utc).isoformat(),
        }

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"), allow_nan=False)

    @classmethod
    def from_dict(cls, payload: dict[str, Any]) -> "AnalysisJob":
        if not isinstance(payload, dict):
            raise ContractError("Job payload must be an object")
        try:
            dataset_data = payload["dataset"]
            return cls(
                schema_version=payload.get("schema_version", "1.0"),
                job_id=payload["job_id"],
                analysis_type=AnalysisType(payload["analysis_type"]),
                dataset=DatasetReference(
                    source=DatasetSource(dataset_data["source"]),
                    accession=dataset_data["accession"],
                    source_url=dataset_data.get("source_url"),
                    organism=dataset_data.get("organism"),
                    dataset_id=dataset_data.get("dataset_id"),
                    dataset_version_id=dataset_data.get("dataset_version_id"),
                ),
                parameters=payload.get("parameters", {}),
                resources=ResourceRequirements(**payload.get("resources", {})),
                created_at=datetime.fromisoformat(payload["created_at"]),
            )
        except (KeyError, TypeError, ValueError) as exc:
            if isinstance(exc, ContractError):
                raise
            raise ContractError(f"Malformed analysis job payload: {exc}") from exc

    @classmethod
    def from_json(cls, payload: str) -> "AnalysisJob":
        try:
            decoded = json.loads(payload)
        except json.JSONDecodeError as exc:
            raise ContractError("Job payload is not valid JSON") from exc
        return cls.from_dict(decoded)

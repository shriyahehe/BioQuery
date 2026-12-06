"""Reproducibility metadata and streaming file fingerprints."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from typing import Any


def sha256_file(path: str | Path, *, chunk_size: int = 1024 * 1024) -> str:
    """Calculate a file SHA-256 without loading the complete file into memory."""
    if chunk_size < 1:
        raise ValueError("chunk_size must be positive")
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(chunk_size), b""):
            digest.update(chunk)
    return digest.hexdigest()


@dataclass(frozen=True)
class InputFingerprint:
    logical_name: str
    sha256: str
    size_bytes: int
    source: str | None = None

    def __post_init__(self) -> None:
        if not self.logical_name.strip():
            raise ValueError("logical_name must not be empty")
        if len(self.sha256) != 64 or any(c not in "0123456789abcdef" for c in self.sha256.lower()):
            raise ValueError("sha256 must be a 64-character hexadecimal digest")
        if self.size_bytes < 0:
            raise ValueError("size_bytes cannot be negative")


@dataclass
class ProvenanceManifest:
    job_id: str
    pipeline_name: str
    pipeline_version: str
    parameters: dict[str, Any]
    software_versions: dict[str, str] = field(default_factory=dict)
    inputs: list[InputFingerprint] = field(default_factory=list)
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    finished_at: datetime | None = None
    status: str = "running"
    warnings: list[str] = field(default_factory=list)

    def finish(self, status: str, *, warning: str | None = None) -> None:
        if status not in {"succeeded", "failed", "cancelled"}:
            raise ValueError("Final status must be succeeded, failed, or cancelled")
        if self.finished_at is not None:
            raise ValueError("Manifest has already been finalized")
        self.status = status
        self.finished_at = datetime.now(timezone.utc)
        if warning:
            self.warnings.append(warning)

    def to_dict(self) -> dict[str, Any]:
        def dt(value: datetime | None) -> str | None:
            return value.astimezone(timezone.utc).isoformat() if value else None

        return {
            "manifest_version": "1.0",
            "job_id": self.job_id,
            "pipeline_name": self.pipeline_name,
            "pipeline_version": self.pipeline_version,
            "parameters": self.parameters,
            "software_versions": dict(sorted(self.software_versions.items())),
            "inputs": [asdict(item) for item in self.inputs],
            "started_at": dt(self.started_at),
            "finished_at": dt(self.finished_at),
            "status": self.status,
            "warnings": list(self.warnings),
        }

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), sort_keys=True, indent=2, allow_nan=False)

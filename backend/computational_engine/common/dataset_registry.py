"""Validated metadata contracts for the BioQuery dataset registry.

The registry stores descriptive metadata and object-storage references. It never
stores large biological payloads in PostgreSQL.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
import re
from uuid import uuid4

from .contracts import ContractError, DatasetReference, DatasetSource


class DatasetVisibility(str, Enum):
    PRIVATE = "private"
    PUBLIC = "public"


class DatasetLifecycle(str, Enum):
    DISCOVERED = "discovered"
    REGISTERED = "registered"
    INGESTING = "ingesting"
    AVAILABLE = "available"
    FAILED = "failed"
    ARCHIVED = "archived"


_ACCESSION_RE = re.compile(r"^[A-Z0-9][A-Z0-9._-]{0,79}$")
_FORMAT_RE = re.compile(r"^[a-z0-9][a-z0-9.+_-]{0,31}$")
_SHA256_RE = re.compile(r"^[a-fA-F0-9]{64}$")


def _non_empty(value: str, field_name: str, *, max_length: int = 500) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ContractError(f"{field_name} must be a non-empty string")
    normalized = value.strip()
    if len(normalized) > max_length:
        raise ContractError(f"{field_name} must be at most {max_length} characters")
    return normalized


@dataclass(frozen=True)
class DatasetVersion:
    """One immutable content version stored outside the relational database."""

    version: int
    file_format: str
    size_bytes: int
    sha256: str
    storage_key: str | None = None
    source_url: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def __post_init__(self) -> None:
        if isinstance(self.version, bool) or not isinstance(self.version, int) or self.version < 1:
            raise ContractError("version must be a positive integer")
        file_format = _non_empty(self.file_format, "file_format", max_length=32).lower()
        if not _FORMAT_RE.fullmatch(file_format):
            raise ContractError("file_format contains unsupported characters")
        object.__setattr__(self, "file_format", file_format)
        if isinstance(self.size_bytes, bool) or not isinstance(self.size_bytes, int) or self.size_bytes < 0:
            raise ContractError("size_bytes must be a non-negative integer")
        if not isinstance(self.sha256, str) or not _SHA256_RE.fullmatch(self.sha256):
            raise ContractError("sha256 must be a 64-character hexadecimal digest")
        object.__setattr__(self, "sha256", self.sha256.lower())
        if self.storage_key is not None:
            key = _non_empty(self.storage_key, "storage_key", max_length=1024)
            if key.startswith("/") or "\\\\" in key or any(part in {".", ".."} for part in key.split("/")):
                raise ContractError("storage_key must be a relative object key without traversal")
            object.__setattr__(self, "storage_key", key)
        if self.source_url is not None and not self.source_url.startswith("https://"):
            raise ContractError("source_url must use HTTPS")
        if self.created_at.tzinfo is None:
            raise ContractError("created_at must be timezone-aware")


@dataclass(frozen=True)
class DatasetRecord:
    """Registry metadata for a source dataset and its immutable versions."""

    source: DatasetSource
    accession: str
    title: str
    owner_id: str | None = None
    organism: str | None = None
    description: str | None = None
    license: str | None = None
    visibility: DatasetVisibility = DatasetVisibility.PRIVATE
    lifecycle: DatasetLifecycle = DatasetLifecycle.DISCOVERED
    dataset_id: str = field(default_factory=lambda: str(uuid4()))
    versions: tuple[DatasetVersion, ...] = ()
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def __post_init__(self) -> None:
        reference = DatasetReference(self.source, self.accession)
        object.__setattr__(self, "source", reference.source)
        object.__setattr__(self, "accession", reference.accession)
        object.__setattr__(self, "title", _non_empty(self.title, "title", max_length=1000))
        if self.owner_id is not None:
            object.__setattr__(self, "owner_id", _non_empty(self.owner_id, "owner_id", max_length=128))
        if self.organism is not None:
            object.__setattr__(self, "organism", _non_empty(self.organism, "organism", max_length=250))
        if self.description is not None:
            object.__setattr__(self, "description", _non_empty(self.description, "description", max_length=5000))
        if self.license is not None:
            object.__setattr__(self, "license", _non_empty(self.license, "license", max_length=250))
        try:
            object.__setattr__(self, "visibility", DatasetVisibility(self.visibility))
            object.__setattr__(self, "lifecycle", DatasetLifecycle(self.lifecycle))
        except ValueError as exc:
            raise ContractError("Invalid dataset visibility or lifecycle state") from exc
        if not self.dataset_id.strip():
            raise ContractError("dataset_id must not be empty")
        if not isinstance(self.versions, tuple) or any(
            not isinstance(version, DatasetVersion) for version in self.versions
        ):
            raise ContractError("versions must be a tuple of DatasetVersion records")
        if len({version.version for version in self.versions}) != len(self.versions):
            raise ContractError("dataset versions must have unique version numbers")
        if self.created_at.tzinfo is None:
            raise ContractError("created_at must be timezone-aware")

    @property
    def latest_version(self) -> DatasetVersion | None:
        return max(self.versions, key=lambda item: item.version, default=None)

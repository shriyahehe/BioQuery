"""Input and resource validation shared by all computational pipelines."""
from __future__ import annotations

from pathlib import Path
from typing import Iterable

from .contracts import ContractError, ResourceRequirements


def validate_file(
    path: str | Path,
    *,
    allowed_suffixes: Iterable[str] | None = None,
    max_size_bytes: int | None = None,
) -> Path:
    """Validate an existing regular input file without reading it into memory."""
    candidate = Path(path)
    if not candidate.exists() or not candidate.is_file():
        raise ContractError(f"Input file does not exist or is not a regular file: {candidate}")
    if allowed_suffixes is not None:
        allowed = {suffix.lower() if suffix.startswith(".") else f".{suffix.lower()}" for suffix in allowed_suffixes}
        if candidate.suffix.lower() not in allowed:
            raise ContractError(f"Unsupported file extension: {candidate.suffix or '<none>'}")
    if max_size_bytes is not None:
        if max_size_bytes < 1:
            raise ContractError("max_size_bytes must be positive")
        if candidate.stat().st_size > max_size_bytes:
            raise ContractError(f"Input exceeds maximum size of {max_size_bytes} bytes")
    return candidate.resolve()


def validate_resource_requirements(
    requirements: ResourceRequirements,
    *,
    available_cpu_cores: int,
    available_memory_gib: float,
    available_disk_gib: float,
) -> None:
    """Fail early when a job requests more resources than its worker advertises."""
    if requirements.cpu_cores > available_cpu_cores:
        raise ContractError("Job requests more CPU cores than the worker provides")
    if requirements.memory_gib > available_memory_gib:
        raise ContractError("Job requests more memory than the worker provides")
    if requirements.disk_gib > available_disk_gib:
        raise ContractError("Job requests more disk than the worker provides")

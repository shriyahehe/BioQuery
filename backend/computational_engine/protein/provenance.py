"""Provenance-manifest adapters for protein sequence analyses."""

from __future__ import annotations

import math
import re
from typing import Any

from computational_engine.common.provenance import (
    InputFingerprint,
    ProvenanceManifest,
)

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


def uniprot_analysis_to_manifest(
    result: dict[str, Any],
    *,
    job_id: str,
    pipeline_version: str = "0.1.0",
) -> ProvenanceManifest:
    """Create a completed provenance manifest from a UniProt analysis response.

    The input fingerprint represents the canonical amino-acid sequence itself.
    Because canonical residues are ASCII, its byte length equals sequence_length.
    """
    if not isinstance(result, dict):
        raise ValueError("result must be a dictionary")
    if not isinstance(job_id, str) or not job_id.strip():
        raise ValueError("job_id must be a non-empty string")
    if not isinstance(pipeline_version, str) or not pipeline_version.strip():
        raise ValueError("pipeline_version must be a non-empty string")

    source = result.get("source")
    accession = result.get("accession")
    source_url = result.get("source_url")
    analysis = result.get("analysis")
    if source != "UniProtKB":
        raise ValueError("result source must be UniProtKB")
    if not isinstance(accession, str) or not accession.strip():
        raise ValueError("result accession must be a non-empty string")
    if not isinstance(source_url, str) or not source_url.startswith("https://"):
        raise ValueError("result source_url must be an HTTPS URL")
    if not isinstance(analysis, dict):
        raise ValueError("result analysis must be a dictionary")

    sequence_length = analysis.get("sequence_length")
    sequence_sha256 = analysis.get("sequence_sha256")
    if (
        isinstance(sequence_length, bool)
        or not isinstance(sequence_length, int)
        or sequence_length < 1
    ):
        raise ValueError("analysis sequence_length must be a positive integer")
    if not isinstance(sequence_sha256, str) or not _SHA256_RE.fullmatch(sequence_sha256):
        raise ValueError("analysis sequence_sha256 must be a lowercase SHA-256 digest")

    charge_ph = analysis.get("charge_ph")
    if (
        isinstance(charge_ph, bool)
        or not isinstance(charge_ph, (int, float))
        or not math.isfinite(charge_ph)
        or not 0 <= charge_ph <= 14
    ):
        raise ValueError("analysis charge_ph must be finite and between 0 and 14")

    software = analysis.get("software")
    if not isinstance(software, dict) or not software:
        raise ValueError("analysis software must be a non-empty version mapping")
    if any(
        not isinstance(name, str)
        or not name.strip()
        or not isinstance(version, str)
        or not version.strip()
        for name, version in software.items()
    ):
        raise ValueError("software names and versions must be non-empty strings")

    warnings = analysis.get("warnings", [])
    if not isinstance(warnings, (list, tuple)) or any(
        not isinstance(item, str) or not item.strip() for item in warnings
    ):
        raise ValueError("analysis warnings must be a list of non-empty strings")

    manifest = ProvenanceManifest(
        job_id=job_id,
        pipeline_name="protein_sequence_analysis",
        pipeline_version=pipeline_version,
        parameters={
            "accession": accession,
            "charge_ph": float(charge_ph),
            "sequence_length": sequence_length,
            "sequence_sha256": sequence_sha256,
        },
        software_versions=dict(software),
        inputs=[
            InputFingerprint(
                logical_name="protein_sequence",
                sha256=sequence_sha256,
                size_bytes=sequence_length,
                source=f"UniProtKB:{accession} ({source_url})",
            )
        ],
        warnings=list(warnings),
    )
    manifest.finish("succeeded")
    return manifest

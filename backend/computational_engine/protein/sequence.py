"""Reproducible physicochemical analysis of canonical protein sequences.

This module computes sequence-derived descriptors. It does not predict a
protein's experimentally observed structure, function, localization, or safety.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
import math
from typing import Iterable

from Bio import __version__ as biopython_version
from Bio.SeqUtils.ProtParam import ProteinAnalysis

from computational_engine.common.contracts import ContractError

CANONICAL_AMINO_ACIDS = frozenset("ACDEFGHIKLMNPQRSTVWY")
MAX_FASTA_RECORDS = 100
MAX_SEQUENCE_LENGTH = 100_000
MAX_HEADER_LENGTH = 500
DEFAULT_PH = 7.0


@dataclass(frozen=True)
class FastaRecord:
    """One FASTA record after syntactic and residue validation."""

    identifier: str
    description: str
    sequence: str


@dataclass(frozen=True)
class ProteinSequenceResult:
    """Sequence-derived descriptors with units and reproducibility metadata."""

    identifier: str
    description: str
    sequence_length: int
    sequence_sha256: str
    molecular_weight_da: float
    theoretical_isoelectric_point: float
    instability_index: float
    aromaticity: float
    gravy: float
    charge_at_ph: float
    charge_ph: float
    secondary_structure_fraction: dict[str, float]
    software: dict[str, str]
    warnings: tuple[str, ...]

    def to_dict(self) -> dict:
        return asdict(self)


def parse_fasta(text: str, *, max_records: int = MAX_FASTA_RECORDS) -> list[FastaRecord]:
    """Parse FASTA text and reject malformed records or non-canonical residues."""
    if not isinstance(text, str) or not text.strip():
        raise ContractError("FASTA input must be a non-empty text string")
    if isinstance(max_records, bool) or not isinstance(max_records, int) or max_records < 1:
        raise ContractError("max_records must be a positive integer")

    records: list[FastaRecord] = []
    current_header: str | None = None
    sequence_parts: list[str] = []

    def finish_record() -> None:
        if current_header is None:
            return
        sequence = "".join(sequence_parts).upper()
        if not sequence:
            raise ContractError(f"FASTA record {current_header!r} has no sequence")
        if len(sequence) > MAX_SEQUENCE_LENGTH:
            raise ContractError(
                f"FASTA record {current_header!r} exceeds {MAX_SEQUENCE_LENGTH} residues"
            )
        invalid = sorted(set(sequence) - CANONICAL_AMINO_ACIDS)
        if invalid:
            raise ContractError(
                f"FASTA record {current_header!r} contains unsupported residues: {''.join(invalid)}"
            )
        identifier = current_header.split(maxsplit=1)[0]
        records.append(FastaRecord(identifier, current_header, sequence))

    for line_number, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith(">"):
            finish_record()
            current_header = line[1:].strip()
            sequence_parts = []
            if not current_header:
                raise ContractError(f"FASTA header on line {line_number} is empty")
            if len(current_header) > MAX_HEADER_LENGTH:
                raise ContractError(f"FASTA header on line {line_number} is too long")
            if len(records) >= max_records:
                raise ContractError(f"FASTA input exceeds the {max_records}-record limit")
        else:
            if current_header is None:
                raise ContractError(
                    f"Sequence data appears before the first FASTA header (line {line_number})"
                )
            compact = "".join(line.split())
            if not compact:
                continue
            if not compact.isalpha():
                raise ContractError(f"Invalid character in FASTA sequence on line {line_number}")
            sequence_parts.append(compact)

    finish_record()
    if not records:
        raise ContractError("FASTA input contains no records")
    return records


def analyze_protein_sequence(record: FastaRecord, *, ph: float = DEFAULT_PH) -> ProteinSequenceResult:
    """Calculate standard physicochemical descriptors for one validated sequence."""
    if not isinstance(record, FastaRecord):
        raise ContractError("record must be a validated FastaRecord")
    if isinstance(ph, bool) or not isinstance(ph, (int, float)) or not math.isfinite(ph) or not 0 <= ph <= 14:
        raise ContractError("pH must be a finite number between 0 and 14")

    # Revalidate direct callers too; FastaRecord can be constructed manually.
    sequence = record.sequence.upper()
    invalid = sorted(set(sequence) - CANONICAL_AMINO_ACIDS)
    if not sequence or len(sequence) > MAX_SEQUENCE_LENGTH or invalid:
        raise ContractError("record sequence must contain 1–100000 canonical amino-acid residues")

    analysis = ProteinAnalysis(sequence)
    helix, turn, sheet = analysis.secondary_structure_fraction()
    warnings: list[str] = []
    if len(sequence) < 10:
        warnings.append("Very short sequence: several physicochemical estimates may be less informative.")
    if len(sequence) > 5000:
        warnings.append("Long sequence: verify that the input represents the intended protein chain.")
    instability = float(analysis.instability_index())
    if instability > 40:
        warnings.append(
            "Instability index exceeds the conventional 40 threshold; this is a sequence-based heuristic, not an experimental stability measurement."
        )

    return ProteinSequenceResult(
        identifier=record.identifier,
        description=record.description,
        sequence_length=len(sequence),
        sequence_sha256=hashlib.sha256(sequence.encode("ascii")).hexdigest(),
        molecular_weight_da=float(analysis.molecular_weight()),
        theoretical_isoelectric_point=float(analysis.isoelectric_point()),
        instability_index=instability,
        aromaticity=float(analysis.aromaticity()),
        gravy=float(analysis.gravy()),
        charge_at_ph=float(analysis.charge_at_pH(float(ph))),
        charge_ph=float(ph),
        secondary_structure_fraction={
            "helix": float(helix),
            "turn": float(turn),
            "sheet": float(sheet),
        },
        software={"biopython": biopython_version},
        warnings=tuple(warnings),
    )


def analyze_fasta(text: str, *, ph: float = DEFAULT_PH) -> list[ProteinSequenceResult]:
    """Analyze all validated records in a bounded FASTA input."""
    return [analyze_protein_sequence(record, ph=ph) for record in parse_fasta(text)]

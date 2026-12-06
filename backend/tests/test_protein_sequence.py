"""Tests for reproducible protein sequence descriptors."""
import hashlib
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from computational_engine.common.contracts import ContractError
from computational_engine.protein.sequence import (
    FastaRecord,
    analyze_fasta,
    analyze_protein_sequence,
    parse_fasta,
)


def test_parse_single_fasta_record_and_normalize_sequence():
    records = parse_fasta(">sp|P04637|P53_HUMAN Tumor protein p53\n acdE\nFGHIK ")
    assert len(records) == 1
    assert records[0].identifier == "sp|P04637|P53_HUMAN"
    assert records[0].sequence == "ACDEFGHIK"


def test_parse_multiple_fasta_records():
    records = parse_fasta(">protein_a\nACDE\n>protein_b description\nFGHI")
    assert [record.identifier for record in records] == ["protein_a", "protein_b"]
    assert [record.sequence for record in records] == ["ACDE", "FGHI"]


@pytest.mark.parametrize("payload", [
    "",
    "ACDEFG",
    ">empty",
    ">bad\nACD*EF",
    ">bad\nACD-X",
    ">bad\nACD123",
    ">   \nACDE",
])
def test_reject_malformed_or_noncanonical_fasta(payload):
    with pytest.raises(ContractError):
        parse_fasta(payload)


def test_parse_enforces_record_limit():
    with pytest.raises(ContractError, match="record limit"):
        parse_fasta(">a\nACDE\n>b\nFGHI", max_records=1)


def test_analysis_is_deterministic_and_contains_reproducibility_fields():
    fasta = ">test_protein Example protein\nACDEFGHIKLMNPQRSTVWY"
    first = analyze_fasta(fasta)[0].to_dict()
    second = analyze_fasta(fasta)[0].to_dict()

    assert first == second
    assert first["sequence_length"] == 20
    assert first["sequence_sha256"] == hashlib.sha256(
        b"ACDEFGHIKLMNPQRSTVWY"
    ).hexdigest()
    assert first["molecular_weight_da"] > 0
    assert 0 <= first["theoretical_isoelectric_point"] <= 14
    assert set(first["secondary_structure_fraction"]) == {"helix", "turn", "sheet"}
    assert first["software"]["biopython"]
    json.dumps(first, allow_nan=False)


def test_ph_is_validated():
    record = FastaRecord("test", "test", "ACDEFGHIK")
    with pytest.raises(ContractError, match="pH"):
        analyze_protein_sequence(record, ph=15)


def test_direct_record_construction_is_revalidated():
    record = FastaRecord("bad", "bad", "ACD*")
    with pytest.raises(ContractError):
        analyze_protein_sequence(record)


def test_short_sequence_emits_caveat():
    result = analyze_fasta(">short\nACDE")[0]
    assert any("Very short" in warning for warning in result.warnings)


def test_unstable_index_warning_is_explicitly_heuristic():
    # Glycine/proline-rich sequences can trigger high instability-index values.
    result = analyze_fasta(">test\n" + "PPPPGGGG" * 8)[0]
    if result.instability_index > 40:
        assert any("not an experimental" in warning for warning in result.warnings)

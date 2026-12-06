"""Tests for UniProtKB-backed protein sequence analysis."""
import asyncio
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from computational_engine.common.contracts import ContractError
from computational_engine.protein import uniprot


def test_analyze_uniprot_accession_uses_verified_fasta(monkeypatch):
    async def fake_request(accession):
        assert accession == "P04637"
        return ">sp|P04637|P53_HUMAN Tumor protein p53\nACDEFGHIKLMNPQRSTVWY"

    monkeypatch.setattr(uniprot, "_request_fasta", fake_request)
    result = asyncio.run(uniprot.analyze_uniprot_accession("p04637"))

    assert result["accession"] == "P04637"
    assert result["source"] == "UniProtKB"
    assert result["analysis"]["sequence_length"] == 20
    assert result["analysis"]["software"]["biopython"]


def test_reject_invalid_accession_before_network_call(monkeypatch):
    async def should_not_run(_accession):
        raise AssertionError("network should not be called")

    monkeypatch.setattr(uniprot, "_request_fasta", should_not_run)
    with pytest.raises(ContractError):
        asyncio.run(uniprot.analyze_uniprot_accession("not-an-accession"))


def test_reject_fasta_for_different_accession(monkeypatch):
    async def fake_request(_accession):
        return ">sp|Q9Y6K9|ABC_HUMAN Different protein\nACDEFGHIK"

    monkeypatch.setattr(uniprot, "_request_fasta", fake_request)
    with pytest.raises(uniprot.UniProtProviderError, match="did not match"):
        asyncio.run(uniprot.analyze_uniprot_accession("P04637"))


def test_not_found_is_a_clear_provider_error(monkeypatch):
    async def fake_request(_accession):
        raise uniprot.UniProtProviderError("UniProtKB accession P04637 was not found.")

    monkeypatch.setattr(uniprot, "_request_fasta", fake_request)
    with pytest.raises(uniprot.UniProtProviderError, match="not found"):
        asyncio.run(uniprot.analyze_uniprot_accession("P04637"))


def test_invalid_ph_is_rejected_after_fetch(monkeypatch):
    async def fake_request(_accession):
        return ">sp|P04637|P53_HUMAN Tumor protein p53\nACDEFGHIK"

    monkeypatch.setattr(uniprot, "_request_fasta", fake_request)
    with pytest.raises(ContractError, match="pH"):
        asyncio.run(uniprot.analyze_uniprot_accession("P04637", ph=20))

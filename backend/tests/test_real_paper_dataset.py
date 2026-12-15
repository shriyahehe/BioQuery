"""Integrity tests for the EIE real-paper evaluation dataset."""

import json
from pathlib import Path

import pytest


PROJECT_ROOT = Path(__file__).resolve().parents[1]

DATASET_PATH = (
    PROJECT_ROOT
    / "evaluation"
    / "dataset"
    / "real_paper_cases.json"
)

SOURCES_PATH = (
    PROJECT_ROOT
    / "evaluation"
    / "dataset"
    / "real_paper_sources.json"
)


@pytest.fixture(scope="module")
def real_dataset():
    with DATASET_PATH.open("r", encoding="utf-8-sig") as file:
        return json.load(file)


@pytest.fixture(scope="module")
def source_registry():
    with SOURCES_PATH.open("r", encoding="utf-8") as file:
        return json.load(file)


def test_dataset_files_exist():
    assert DATASET_PATH.is_file()
    assert SOURCES_PATH.is_file()


def test_dataset_has_expected_type(real_dataset):
    assert real_dataset.get("dataset_type") == "real_paper_pilot"


def test_dataset_contains_cases(real_dataset):
    cases = real_dataset.get("cases")

    assert isinstance(cases, list)
    assert len(cases) > 0


def test_source_registry_contains_sources(source_registry):
    sources = source_registry.get("sources")

    assert isinstance(sources, list)
    assert len(sources) > 0


def test_case_ids_are_present_and_unique(real_dataset):
    cases = real_dataset["cases"]

    case_ids = [case.get("id") for case in cases]

    assert all(
        isinstance(case_id, str) and case_id.strip()
        for case_id in case_ids
    ), "Every case must have a non-empty ID."

    assert len(case_ids) == len(set(case_ids)), (
        "Duplicate case IDs found."
    )


def test_source_ids_are_present_and_unique(source_registry):
    sources = source_registry["sources"]

    source_ids = [source.get("source_id") for source in sources]

    assert all(
        isinstance(source_id, str) and source_id.strip()
        for source_id in source_ids
    ), "Every source must have a non-empty source_id."

    assert len(source_ids) == len(set(source_ids)), (
        "Duplicate source IDs found in the registry."
    )


def test_every_case_references_an_existing_source(
    real_dataset,
    source_registry,
):
    registered_ids = {
        source["source_id"]
        for source in source_registry["sources"]
    }

    invalid_mappings = [
        (case.get("id"), case.get("source_id"))
        for case in real_dataset["cases"]
        if case.get("source_id") not in registered_ids
    ]

    assert not invalid_mappings, (
        f"Cases reference missing sources: {invalid_mappings}"
    )


def test_every_source_has_required_metadata(source_registry):
    for source in source_registry["sources"]:
        source_id = source.get("source_id", "<unknown>")

        assert isinstance(source.get("title"), str) and (
            source["title"].strip()
        ), f"{source_id} has no valid title."

        url = source.get("url")

        assert isinstance(url, str) and url.startswith("https://"), (
            f"{source_id} has an invalid or missing HTTPS URL."
        )

        assert (
            source.get("pmcid")
            or source.get("pmid")
            or source.get("doi")
        ), f"{source_id} has no publication identifier."


def test_every_case_has_valid_passages(real_dataset):
    for case in real_dataset["cases"]:
        case_id = case.get("id", "<unknown>")
        passages = case.get("passages")

        assert isinstance(passages, list) and passages, (
            f"{case_id} has no passages."
        )

        passage_ids = []

        for passage in passages:
            passage_id = passage.get("passage_id")
            text = passage.get("text")

            assert isinstance(passage_id, str) and passage_id.strip(), (
                f"{case_id} contains a passage without a valid ID."
            )

            assert isinstance(text, str) and text.strip(), (
                f"{case_id} contains an empty passage."
            )

            passage_ids.append(passage_id)

        assert len(passage_ids) == len(set(passage_ids)), (
            f"{case_id} contains duplicate passage IDs."
        )


def test_every_case_has_a_valid_gold_annotation(real_dataset):
    valid_statuses = {
        "supported",
        "partially_supported",
        "contradicted",
        "insufficient_evidence",
    }

    for case in real_dataset["cases"]:
        case_id = case.get("id", "<unknown>")

        assert case.get("expected_status") in valid_statuses, (
            f"{case_id} has an invalid expected_status."
        )

        rationale = case.get("gold_rationale")

        assert isinstance(rationale, str) and rationale.strip(), (
            f"{case_id} has no valid gold rationale."
        )


def test_every_case_has_a_review_status(real_dataset):
    valid_review_statuses = {
        "human_reviewed",
        "human_reviewed_single_reviewer",
    }

    for case in real_dataset["cases"]:
        assert case.get("review_status") in valid_review_statuses, (
            f'{case.get("id", "<unknown>")} has an invalid review status.'
        )
"""Run the EIE real-paper evaluation pilot."""

from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
from typing import Any

from evaluation.runner import (
    evaluate_cases,
    save_report,
)

REAL_DATASET_PATH = (
    Path(__file__).resolve().parent
    / "dataset"
    / "real_paper_cases.json"
)

DEFAULT_OUTPUT_PATH = (
    Path(__file__).resolve().parent
    / "results"
    / "real_paper_pilot_v1.json"
)


def load_real_dataset(reviewed_only: bool = False) -> dict[str, Any]:
    """Load and validate the real-paper dataset.

    By default, every case must be human-reviewed.
    With reviewed_only=True, only human-reviewed cases are returned.
    """

    # Read the real-paper JSON directly. The generic load_dataset helper
    # normalizes records for the synthetic benchmark and can drop this
    # dataset's original "id" field.
    with REAL_DATASET_PATH.open("r", encoding="utf-8") as dataset_file:
        dataset = json.load(dataset_file)

    if dataset.get("dataset_type") != "real_paper_pilot":
        raise ValueError("Unexpected real-paper dataset type.")

    all_cases = dataset["cases"]

    # Preserve the source identifier and also expose the generic runner's
    # expected case_id alias.
    for case in all_cases:
        if case.get("id") and not case.get("case_id"):
            case["case_id"] = case["id"]

    if reviewed_only:
        cases = [
            case
            for case in all_cases
            if case.get("review_status") in {"human_reviewed", "human_reviewed_single_reviewer"}
        ]

        if not cases:
            raise ValueError(
                "No human-reviewed cases are available for evaluation."
            )

        print(
            f"Reviewed-only mode: selected {len(cases)} "
            f"of {len(all_cases)} cases."
        )
    else:
        cases = all_cases

        if not all(
            case.get("review_status") in {"human_reviewed", "human_reviewed_single_reviewer"}
            for case in cases
        ):
            raise ValueError(
                "Every case must be human-reviewed before full evaluation. "
                "Use --reviewed-only for a preliminary subset evaluation."
            )

    if not all(
        isinstance(case.get("gold_rationale"), str)
        and case["gold_rationale"].strip()
        for case in cases
    ):
        raise ValueError(
            "Every evaluated case must contain a human annotation rationale."
        )

    dataset["cases"] = cases
    dataset["evaluated_case_count"] = len(cases)
    dataset["total_dataset_case_count"] = len(all_cases)

    return dataset


def select_cases(
    cases: list[dict[str, Any]],
    case_ids: list[str] | None,
) -> list[dict[str, Any]]:
    """Select requested case IDs while preserving dataset order."""

    if not case_ids:
        return cases

    requested_ids = list(dict.fromkeys(case_ids))
    cases_by_id = {
        str(case.get("id", "")): case
        for case in cases
    }

    missing_ids = [
        case_id
        for case_id in requested_ids
        if case_id not in cases_by_id
    ]

    if missing_ids:
        available_ids = ", ".join(
            str(case.get("id", "<missing-id>"))
            for case in cases
        )
        raise ValueError(
            f"Unknown or unavailable case ID(s): {', '.join(missing_ids)}. "
            f"Available cases in the selected dataset: {available_ids}"
        )

    requested_set = set(requested_ids)
    selected = [
        case
        for case in cases
        if str(case.get("id", "")) in requested_set
    ]

    print(
        f"Case filter: selected {len(selected)} case(s): "
        f"{', '.join(requested_ids)}."
    )

    return selected


async def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run the BioQuery EIE real-paper evaluation pilot."
    )

    parser.add_argument(
        "--batch-size",
        type=int,
        default=5,
        help="Number of cases per semantic-assessment request.",
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help="Path where the evaluation report will be saved.",
    )

    parser.add_argument(
        "--reviewed-only",
        action="store_true",
        help=(
            "Evaluate only human-reviewed cases. "
            "Use this for preliminary subset evaluation."
        ),
    )

    case_group = parser.add_mutually_exclusive_group()
    case_group.add_argument(
        "--case-id",
        type=str,
        help="Evaluate one specific case ID.",
    )
    case_group.add_argument(
        "--case-ids",
        nargs="+",
        metavar="CASE_ID",
        help="Evaluate multiple specific case IDs.",
    )

    args = parser.parse_args()

    if args.batch_size < 1:
        raise ValueError("Batch size must be at least 1.")

    dataset = load_real_dataset(
        reviewed_only=args.reviewed_only
    )

    cases = dataset["cases"]
    requested_case_ids = (
        [args.case_id]
        if args.case_id
        else args.case_ids
    )
    cases = select_cases(cases, requested_case_ids)

    if not cases:
        raise ValueError("No cases were selected for evaluation.")

    total_dataset_case_count = dataset["total_dataset_case_count"]
    selected_case_count = len(cases)
    is_subset = (
        args.reviewed_only
        or requested_case_ids is not None
        or selected_case_count != total_dataset_case_count
    )

    print(f"\nDataset: {dataset['dataset_name']}")
    print(f"Version: {dataset['version']}")
    print(f"Dataset type: {dataset['dataset_type']}")
    print(f"Cases evaluated: {selected_case_count}")
    print(f"Total cases in dataset: {total_dataset_case_count}")
    print(f"Batch size: {args.batch_size}")
    print(
        "Evaluation mode: "
        f"{'PRELIMINARY SUBSET' if is_subset else 'FULL DATASET'}"
    )

    print("\nStarting real-paper semantic assessment...")

    report = await evaluate_cases(
        cases,
        batch_size=args.batch_size,
        dataset_name=dataset["dataset_name"],
        dataset_version=dataset["version"],
    )

    report["dataset_type"] = "real_paper_pilot"
    report["annotation_status"] = (
        "human_reviewed_subset_preliminary"
        if is_subset
        else dataset.get("annotation_status", "unknown")
    )
    report["reviewer_count"] = dataset.get("reviewer_count")
    report["evaluation_mode"] = (
        "selected_cases_preliminary"
        if requested_case_ids is not None
        else (
            "reviewed_subset_preliminary"
            if args.reviewed_only
            else "full_dataset"
        )
    )
    report["evaluated_case_count"] = selected_case_count
    report["total_dataset_case_count"] = total_dataset_case_count
    report["selected_case_ids"] = [
        str(case.get("id", ""))
        for case in cases
    ]

    save_report(report, args.output)

    metrics = report["metrics"]

    print("\nReal-paper evaluation complete.")
    print(f"Accuracy: {metrics['accuracy']:.3f}")
    print(f"Macro F1: {metrics['macro_f1']:.3f}")
    print(f"Abstention rate: {metrics['abstention_rate']:.3f}")

    for prediction in report["predictions"]:
        print(
            f"\n{prediction['case_id']}: "
            f"{prediction['predicted']} "
            f"(expected: {prediction['expected']})"
        )
        print(f"Confidence: {prediction['confidence']}")
        print(f"Rationale: {prediction['rationale']}")

    print(f"\nReport saved to: {args.output}")


if __name__ == "__main__":
    asyncio.run(main())


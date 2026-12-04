
"""Run the EIE semantic evidence evaluation benchmark."""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parents[1]

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import assess_evidence_claims
from evaluation.metrics import calculate_metrics


DATASET_PATH = (
    Path(__file__).resolve().parent
    / "dataset"
    / "gold_cases.json"
)

DEFAULT_OUTPUT_PATH = (
    Path(__file__).resolve().parent
    / "results"
    / "latest_report.json"
)

VALID_LABELS = {
    "supported",
    "partially_supported",
    "contradicted",
    "insufficient_evidence",
}


def load_dataset(path: Path = DATASET_PATH) -> dict[str, Any]:
    """Load and validate the gold evaluation dataset."""
    with path.open("r", encoding="utf-8") as file:
        dataset = json.load(file)

    if not isinstance(dataset, dict):
        raise ValueError("Dataset root must be a JSON object.")

    cases = dataset.get("cases")

    if not isinstance(cases, list) or not cases:
        raise ValueError("Dataset must contain a non-empty cases array.")

    seen_ids = set()

    for case in cases:
        if not isinstance(case, dict):
            raise ValueError("Every evaluation case must be an object.")

        case_id = case.get("id")

        if not isinstance(case_id, str) or not case_id:
            raise ValueError("Every case must have a non-empty ID.")

        if case_id in seen_ids:
            raise ValueError(f"Duplicate evaluation case ID: {case_id}")

        seen_ids.add(case_id)

        if not isinstance(case.get("claim"), str) or not case["claim"].strip():
            raise ValueError(f"Case {case_id} has an invalid claim.")

        if not isinstance(case.get("passages"), list) or not case["passages"]:
            raise ValueError(f"Case {case_id} must contain passages.")

        if case.get("expected_status") not in VALID_LABELS:
            raise ValueError(f"Case {case_id} has an invalid gold label.")

        passage_ids = set()

        for passage in case["passages"]:
            if not isinstance(passage, dict):
                raise ValueError(
                    f"Case {case_id} contains an invalid passage."
                )

            passage_id = passage.get("passage_id")
            passage_text = passage.get("text")

            if not isinstance(passage_id, str) or not passage_id:
                raise ValueError(
                    f"Case {case_id} contains an invalid passage ID."
                )

            if passage_id in passage_ids:
                raise ValueError(
                    f"Case {case_id} contains duplicate passage IDs."
                )

            if not isinstance(passage_text, str) or not passage_text.strip():
                raise ValueError(
                    f"Case {case_id} contains empty passage text."
                )

            passage_ids.add(passage_id)

    return dataset


def select_cases(
    cases: list[dict[str, Any]],
    case_id: str | None = None,
    case_ids: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Select one or more cases while preserving dataset order."""
    if case_id and case_ids:
        raise ValueError(
            "Use either --case-id or --case-ids, not both."
        )

    if case_id:
        requested_ids = [case_id]
    elif case_ids:
        requested_ids = case_ids
    else:
        return cases

    if len(requested_ids) != len(set(requested_ids)):
        raise ValueError("Duplicate case IDs were supplied.")

    cases_by_id = {case["id"]: case for case in cases}

    missing_ids = [
        requested_id
        for requested_id in requested_ids
        if requested_id not in cases_by_id
    ]

    if missing_ids:
        raise ValueError(
            f"Evaluation case(s) not found: {', '.join(missing_ids)}"
        )

    requested_set = set(requested_ids)

    return [
        case for case in cases
        if case["id"] in requested_set
    ]


def prepare_evaluation_batch(
    cases: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Prepare production-compatible claims without exposing gold labels."""
    claims = []
    passages = []

    for case in cases:
        case_passage_ids = []

        for passage_index, passage in enumerate(case["passages"]):
            unique_id = f"EVAL-{case['id']}-P{passage_index + 1}"
            case_passage_ids.append(unique_id)

            passages.append({
                "passage_id": unique_id,
                "section": "Evaluation passage",
                "text": passage["text"],
            })

        claims.append({
            "category": "finding",
            "statement": case["claim"],
            "evidence_passage_ids": case_passage_ids,
            "reasoning": "Evaluation benchmark input.",
            "citation_status": "locator_verified",
            "evidence_assessment_status": "not_assessed",
            "_evaluation_case_id": case["id"],
        })

    return claims, passages


async def evaluate_cases(
    cases: list[dict[str, Any]],
    batch_size: int = 5,
    dataset_name: str = "EIE Controlled Evidence Benchmark",
    dataset_version: str = "unknown",
) -> dict[str, Any]:
    """Evaluate cases using the production semantic assessment function."""
    if batch_size < 1:
        raise ValueError("Batch size must be at least 1.")

    all_predictions = []

    for start in range(0, len(cases), batch_size):
        batch = cases[start:start + batch_size]

        claims, passages = prepare_evaluation_batch(batch)

        assessed_claims = await assess_evidence_claims(
            claims,
            passages,
        )

        predictions_by_id = {}

        for claim in assessed_claims:
            case_id = claim.get("_evaluation_case_id")

            if case_id:
                predictions_by_id[case_id] = {
                    "predicted": claim.get("evidence_support_status"),
                    "assessment_status": claim.get(
                        "evidence_assessment_status",
                        "not_assessed",
                    ),
                    "rationale": claim.get(
                        "evidence_assessment_rationale"
                    ),
                    "confidence": claim.get(
                        "evidence_assessment_confidence"
                    ),
                    "method": claim.get(
                        "evidence_assessment_method"
                    ),
                }

        for case in batch:
            result = predictions_by_id.get(case["id"], {})

            predicted = result.get("predicted")
            expected = case["expected_status"]

            all_predictions.append({
                "case_id": case["id"],
                "expected": expected,
                "predicted": predicted,
                "correct": predicted == expected,
                "assessment_status": result.get(
                    "assessment_status",
                    "not_assessed",
                ),
                "confidence": result.get("confidence"),
                "rationale": result.get("rationale"),
                "method": result.get("method"),
            })

    expected_labels = [
        item["expected"] for item in all_predictions
    ]

    predicted_labels = [
        item["predicted"] for item in all_predictions
    ]

    metrics = calculate_metrics(
        expected_labels,
        predicted_labels,
    )

    return {
        "dataset_name": dataset_name,
        "dataset_version": dataset_version,
        "evaluation_timestamp": datetime.now(
            timezone.utc
        ).isoformat(),
        "batch_size": batch_size,
        "metrics": metrics,
        "predictions": all_predictions,
    }


def save_report(
    report: dict[str, Any],
    output_path: Path = DEFAULT_OUTPUT_PATH,
) -> None:
    """Save the evaluation report as JSON."""
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with output_path.open("w", encoding="utf-8") as file:
        json.dump(
            report,
            file,
            indent=2,
            ensure_ascii=False,
        )


async def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run the BioQuery EIE evaluation benchmark."
    )

    parser.add_argument(
        "--batch-size",
        type=int,
        default=5,
        help="Number of cases per Gemini assessment request.",
    )

    parser.add_argument(
        "--case-id",
        type=str,
        help="Evaluate only the specified case ID.",
    )

    parser.add_argument(
        "--case-ids",
        nargs="+",
        help="Evaluate multiple specified case IDs.",
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help="Path where the JSON evaluation report will be saved.",
    )

    args = parser.parse_args()

    dataset = load_dataset()
    cases = select_cases(
        dataset["cases"],
        case_id=args.case_id,
        case_ids=args.case_ids,
    )

    print(f"Dataset: {dataset.get('dataset_name', 'Unnamed dataset')}")
    print(f"Version: {dataset.get('version', 'unknown')}")
    print(f"Cases: {len(cases)}")
    print(f"Batch size: {args.batch_size}")

    if args.case_id:
        print(f"Focused evaluation: {args.case_id}")
    elif args.case_ids:
        print(f"Selected cases: {', '.join(case['id'] for case in cases)}")

    print("Starting semantic assessment...")

    report = await evaluate_cases(
        cases,
        batch_size=args.batch_size,
        dataset_name=dataset.get(
            "dataset_name",
            "Unnamed dataset",
        ),
        dataset_version=dataset.get("version", "unknown"),
    )

    save_report(report, args.output)

    metrics = report["metrics"]

    print("\nEvaluation complete.")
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

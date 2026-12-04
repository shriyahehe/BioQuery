
"""Metrics for evaluating EIE semantic evidence assessments."""

from __future__ import annotations

from typing import Any, Sequence


EVIDENCE_LABELS = (
    "supported",
    "partially_supported",
    "contradicted",
    "insufficient_evidence",
)

ABSTENTION_LABEL = "not_assessed"

PREDICTION_LABELS = (*EVIDENCE_LABELS, ABSTENTION_LABEL)


def calculate_metrics(
    expected: Sequence[str],
    predicted: Sequence[str | None],
) -> dict[str, Any]:
    """
    Calculate classification metrics for EIE predictions.

    Abstentions are counted as incorrect predictions:
    - They remain in the accuracy denominator.
    - They count as false negatives for their expected class.
    - They appear in a separate confusion-matrix column.

    The macro F1 score is calculated across the four evidence classes,
    excluding the abstention label as a target class.
    """
    if len(expected) != len(predicted):
        raise ValueError(
            "Expected and predicted sequences must have equal lengths."
        )

    if not expected:
        raise ValueError("At least one evaluation example is required.")

    normalized_expected = list(expected)
    normalized_predicted = [
        ABSTENTION_LABEL if value is None else value
        for value in predicted
    ]

    for label in normalized_expected:
        if label not in EVIDENCE_LABELS:
            raise ValueError(f"Invalid expected label: {label!r}")

    for label in normalized_predicted:
        if label not in PREDICTION_LABELS:
            raise ValueError(f"Invalid predicted label: {label!r}")

    confusion_matrix = {
        actual: {predicted_label: 0 for predicted_label in PREDICTION_LABELS}
        for actual in EVIDENCE_LABELS
    }

    for actual, predicted_label in zip(
        normalized_expected,
        normalized_predicted,
    ):
        confusion_matrix[actual][predicted_label] += 1

    total = len(normalized_expected)

    correct = sum(
        actual == predicted_label
        for actual, predicted_label in zip(
            normalized_expected,
            normalized_predicted,
        )
    )

    accuracy = correct / total

    per_class: dict[str, dict[str, int | float]] = {}
    f1_scores = []
    weighted_f1_total = 0.0

    for label in EVIDENCE_LABELS:
        true_positive = confusion_matrix[label][label]

        false_positive = sum(
            confusion_matrix[other][label]
            for other in EVIDENCE_LABELS
            if other != label
        )

        false_negative = sum(
            confusion_matrix[label][other]
            for other in PREDICTION_LABELS
            if other != label
        )

        support = sum(confusion_matrix[label].values())

        precision_denominator = true_positive + false_positive
        recall_denominator = true_positive + false_negative

        precision = (
            true_positive / precision_denominator
            if precision_denominator
            else 0.0
        )

        recall = (
            true_positive / recall_denominator
            if recall_denominator
            else 0.0
        )

        f1_denominator = precision + recall

        f1 = (
            2 * precision * recall / f1_denominator
            if f1_denominator
            else 0.0
        )

        per_class[label] = {
            "support": support,
            "true_positive": true_positive,
            "false_positive": false_positive,
            "false_negative": false_negative,
            "precision": precision,
            "recall": recall,
            "f1": f1,
        }

        f1_scores.append(f1)
        weighted_f1_total += f1 * support

    macro_f1 = sum(f1_scores) / len(EVIDENCE_LABELS)

    weighted_f1 = weighted_f1_total / total

    abstentions = sum(
        label == ABSTENTION_LABEL
        for label in normalized_predicted
    )

    return {
        "total_examples": total,
        "correct_predictions": correct,
        "incorrect_predictions": total - correct,
        "accuracy": accuracy,
        "macro_f1": macro_f1,
        "weighted_f1": weighted_f1,
        "abstention_count": abstentions,
        "abstention_rate": abstentions / total,
        "per_class": per_class,
        "confusion_matrix": confusion_matrix,
    }

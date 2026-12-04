
import pytest

from evaluation.metrics import (
    ABSTENTION_LABEL,
    EVIDENCE_LABELS,
    calculate_metrics,
)


def test_perfect_predictions_return_perfect_metrics():
    labels = list(EVIDENCE_LABELS)

    result = calculate_metrics(labels, labels)

    assert result["accuracy"] == 1.0
    assert result["macro_f1"] == 1.0
    assert result["weighted_f1"] == 1.0
    assert result["abstention_rate"] == 0.0


def test_confusion_matrix_tracks_misclassifications():
    expected = ["supported", "supported", "contradicted"]

    predicted = [
        "supported",
        "partially_supported",
        "contradicted",
    ]

    result = calculate_metrics(expected, predicted)

    assert result["confusion_matrix"]["supported"]["supported"] == 1
    assert (
        result["confusion_matrix"]["supported"]["partially_supported"]
        == 1
    )
    assert result["confusion_matrix"]["contradicted"]["contradicted"] == 1


def test_abstentions_count_as_incorrect_predictions():
    expected = ["supported", "contradicted"]

    predicted = ["supported", None]

    result = calculate_metrics(expected, predicted)

    assert result["correct_predictions"] == 1
    assert result["incorrect_predictions"] == 1
    assert result["accuracy"] == 0.5
    assert result["abstention_count"] == 1
    assert result["abstention_rate"] == 0.5


def test_abstentions_count_as_false_negatives():
    expected = ["supported", "supported"]

    predicted = ["supported", ABSTENTION_LABEL]

    result = calculate_metrics(expected, predicted)

    assert result["per_class"]["supported"]["true_positive"] == 1
    assert result["per_class"]["supported"]["false_negative"] == 1
    assert result["per_class"]["supported"]["recall"] == 0.5


def test_macro_f1_uses_all_four_classes():
    expected = list(EVIDENCE_LABELS)

    predicted = [
        "supported",
        "partially_supported",
        "contradicted",
        "supported",
    ]

    result = calculate_metrics(expected, predicted)

    assert result["per_class"]["insufficient_evidence"]["f1"] == 0.0
    assert result["macro_f1"] == pytest.approx(2 / 3)


def test_mismatched_input_lengths_raise_error():
    with pytest.raises(ValueError, match="equal lengths"):
        calculate_metrics(
            ["supported"],
            ["supported", "contradicted"],
        )


def test_empty_dataset_raises_error():
    with pytest.raises(ValueError, match="At least one"):
        calculate_metrics([], [])


def test_invalid_expected_label_raises_error():
    with pytest.raises(ValueError, match="Invalid expected label"):
        calculate_metrics(
            ["unknown"],
            ["supported"],
        )


def test_invalid_predicted_label_raises_error():
    with pytest.raises(ValueError, match="Invalid predicted label"):
        calculate_metrics(
            ["supported"],
            ["unknown"],
        )

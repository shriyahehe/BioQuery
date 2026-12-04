
"""Validation helpers for evidence-grounded paper analysis."""
from __future__ import annotations

from typing import Any


VALID_EVIDENCE_STATUSES = {
    "supported",
    "partially_supported",
    "contradicted",
    "insufficient_evidence",
}

VALID_CONFIDENCE_LEVELS = {
    "low",
    "medium",
    "high",
}


def validate_evidence_citations(
    analysis: dict[str, Any],
    passages: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Validate citation locators without claiming semantic evidence support.

    A locator is verified only when every cited passage ID exists in the
    supplied source passages. Semantic support must be assessed separately.
    """
    valid_ids = {
        str(item["passage_id"])
        for item in passages
        if isinstance(item, dict) and item.get("passage_id")
    }

    raw_claims = analysis.get("claims", [])
    if not isinstance(raw_claims, list):
        raw_claims = []

    validated_claims = []
    rejected_claims = 0

    for claim in raw_claims:
        if not isinstance(claim, dict):
            rejected_claims += 1
            continue

        statement = claim.get("statement")
        cited = claim.get("evidence_passage_ids")

        if not isinstance(statement, str) or not statement.strip():
            rejected_claims += 1
            continue

        if not isinstance(cited, list) or not cited:
            rejected_claims += 1
            continue

        if any(
            not isinstance(value, (str, int))
            or not str(value).strip()
            for value in cited
        ):
            rejected_claims += 1
            continue

        normalized = list(dict.fromkeys(str(value) for value in cited))

        if any(value not in valid_ids for value in normalized):
            rejected_claims += 1
            continue

        validated_claims.append({
            **claim,
            "evidence_passage_ids": normalized,
            "citation_status": "locator_verified",
            "evidence_assessment_status": "not_assessed",
        })

    return {
        **analysis,
        "claims": validated_claims,
        "citation_validation": {
            "valid_passage_ids": sorted(valid_ids),
            "accepted_claims": len(validated_claims),
            "rejected_claims": rejected_claims,
            "status": "complete" if rejected_claims == 0 else "partial",
        },
    }


def apply_evidence_assessments(
    claims: list[dict[str, Any]],
    assessments: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Apply validated model-assisted semantic assessments to claims.

    Invalid, missing, or ambiguous assessments leave claims unassessed.
    Citation locator status is never changed by this function.
    """
    if not isinstance(claims, list):
        return []

    if not isinstance(assessments, list):
        assessments = []

    # Group assessments by claim index. Duplicate assessments are ambiguous
    # and must not be silently resolved by choosing one.
    assessments_by_index: dict[int, list[dict[str, Any]]] = {}

    for assessment in assessments:
        if not isinstance(assessment, dict):
            continue

        index = assessment.get("claim_index")

        # bool is a subclass of int in Python, so reject it explicitly.
        if isinstance(index, bool) or not isinstance(index, int):
            continue

        if index < 0 or index >= len(claims):
            continue

        assessments_by_index.setdefault(index, []).append(assessment)

    results = []

    for index, claim in enumerate(claims):
        if not isinstance(claim, dict):
            results.append(claim)
            continue

        updated_claim = {
            **claim,
            "evidence_assessment_status": "not_assessed",
        }

        # Never assess claims whose citation locators were not verified.
        if claim.get("citation_status") != "locator_verified":
            results.append(updated_claim)
            continue

        matching = assessments_by_index.get(index, [])

        if len(matching) != 1:
            results.append(updated_claim)
            continue

        assessment = matching[0]

        status = assessment.get("status")
        rationale = assessment.get("rationale")
        confidence = assessment.get("confidence")

        if status not in VALID_EVIDENCE_STATUSES:
            results.append(updated_claim)
            continue

        if not isinstance(rationale, str) or not rationale.strip():
            results.append(updated_claim)
            continue

        if confidence not in VALID_CONFIDENCE_LEVELS:
            results.append(updated_claim)
            continue

        updated_claim.update({
            "evidence_support_status": status,
            "evidence_assessment_status": "assessed",
            "evidence_assessment_rationale": rationale.strip(),
            "evidence_assessment_confidence": confidence,
            "evidence_assessment_method": "model_assisted",
        })

        results.append(updated_claim)

    return results

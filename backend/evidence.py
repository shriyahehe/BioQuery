"""Validation helpers for evidence-grounded paper analysis."""
from __future__ import annotations

from typing import Any


def validate_evidence_citations(
    analysis: dict[str, Any],
    passages: list[dict[str, Any]],
) -> dict[str, Any]:
    """Remove claims with fabricated/missing passage IDs and report validation."""
    valid_ids = {
        str(item.get("passage_id"))
        for item in passages
        if item.get("passage_id")
    }
    validated_claims = []
    rejected_claims = 0

    claims = analysis.get("claims", [])
    if not isinstance(claims, list):
        claims = []
        rejected_claims += 1

    allowed_categories = {"finding", "limitation", "research_gap", "interpretation"}

    for claim in claims:
        if not isinstance(claim, dict):
            rejected_claims += 1
            continue

        category = claim.get("category")
        statement = claim.get("statement")
        reasoning = claim.get("reasoning")
        cited = claim.get("evidence_passage_ids")

        if (
            category not in allowed_categories
            or not isinstance(statement, str)
            or not statement.strip()
            or not isinstance(reasoning, str)
            or not isinstance(cited, list)
            or not cited
            or any(not isinstance(value, str) or not value for value in cited)
        ):
            rejected_claims += 1
            continue

        normalized = list(dict.fromkeys(cited))
        if any(value not in valid_ids for value in normalized):
            rejected_claims += 1
            continue

        validated_claims.append({
            **claim,
            "evidence_passage_ids": normalized,
            "citation_status": "verified",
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

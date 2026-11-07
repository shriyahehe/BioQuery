"""Publication trend calculations for BioQuery.

The forecasting model is intentionally transparent: ordinary least squares over
annual PubMed counts, with a residual-based uncertainty band. It forecasts
publication volume only; it does not predict scientific breakthroughs.
"""
from __future__ import annotations

import math
from typing import Sequence


def _linear_fit(values: Sequence[int]) -> tuple[float, float, float]:
    """Return intercept, slope, and residual standard error for x=0..n-1."""
    n = len(values)
    x_mean = (n - 1) / 2
    y_mean = sum(values) / n
    denominator = sum((index - x_mean) ** 2 for index in range(n))
    slope = (
        sum((index - x_mean) * (value - y_mean) for index, value in enumerate(values))
        / denominator
        if denominator
        else 0.0
    )
    intercept = y_mean - slope * x_mean
    residuals = [
        value - (intercept + slope * index)
        for index, value in enumerate(values)
    ]
    residual_error = (
        math.sqrt(sum(error ** 2 for error in residuals) / (n - 2))
        if n > 2
        else 0.0
    )
    return intercept, slope, residual_error


def analyse_publication_trend(
    annual_counts: Sequence[dict[str, int]],
    forecast_years: int = 3,
) -> dict:
    """Calculate growth indicators and a conservative linear forecast."""
    if len(annual_counts) < 3:
        raise ValueError("At least three annual observations are required.")
    if not 1 <= forecast_years <= 5:
        raise ValueError("Forecast horizon must be between 1 and 5 years.")

    ordered = sorted(annual_counts, key=lambda item: item["year"])
    years = [int(item["year"]) for item in ordered]
    counts = [max(0, int(item["count"])) for item in ordered]
    if len(set(years)) != len(years):
        raise ValueError("Annual observations must have unique years.")

    # Fill missing years with zero so the time axis remains honest and regular.
    full_years = list(range(years[0], years[-1] + 1))
    count_by_year = dict(zip(years, counts))
    counts = [count_by_year.get(year, 0) for year in full_years]

    latest = counts[-1]
    previous = counts[-2]
    growth_rate = ((latest - previous) / previous * 100) if previous else None

    intercept, slope, residual_error = _linear_fit(counts)
    forecast = []
    n = len(counts)
    for step in range(1, forecast_years + 1):
        estimate = max(0, round(intercept + slope * (n - 1 + step)))
        # A widening, residual-based band communicates uncertainty without
        # pretending this simple baseline is a calibrated prediction interval.
        margin = round(1.96 * residual_error * math.sqrt(1 + step / n))
        forecast.append({
            "year": full_years[-1] + step,
            "predicted_count": estimate,
            "lower_bound": max(0, estimate - margin),
            "upper_bound": estimate + margin,
        })

    baseline = counts[0]
    overall_change = (
        ((latest - baseline) / baseline * 100) if baseline else None
    )
    direction = (
        "growing" if slope > max(1.0, abs(sum(counts) / len(counts)) * 0.01)
        else "declining" if slope < -max(1.0, abs(sum(counts) / len(counts)) * 0.01)
        else "stable"
    )

    return {
        "history": [
            {"year": year, "count": count}
            for year, count in zip(full_years, counts)
        ],
        "forecast": forecast,
        "metrics": {
            "latest_year": full_years[-1],
            "latest_count": latest,
            "previous_year_count": previous,
            "year_over_year_change_percent": round(growth_rate, 1) if growth_rate is not None else None,
            "overall_change_percent": round(overall_change, 1) if overall_change is not None else None,
            "average_annual_count": round(sum(counts) / len(counts), 1),
            "direction": direction,
            "linear_slope_per_year": round(slope, 2),
        },
        "method": "Ordinary least-squares linear trend over annual publication counts.",
        "caveats": [
            "Counts reflect PubMed records matching the query and publication-date filter; indexing and query wording affect results.",
            "The forecast is an exploratory baseline, not a prediction of scientific impact or future discoveries.",
            "Uncertainty bands are residual-based indicators, not calibrated confidence intervals.",
        ],
    }

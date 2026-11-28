"""Pure Travel Price Index formulas.

These functions are the only place index arithmetic is defined.
The UI must display values returned by the API, not constants copied from this file.
"""

from __future__ import annotations

import math
import statistics
from typing import Any


def validate_fare(fare: Any) -> float:
    if isinstance(fare, bool) or not isinstance(fare, (int, float)):
        raise ValueError("invalid fare")
    value = float(fare)
    if not math.isfinite(value) or value < 0:
        raise ValueError("invalid fare")
    return value


def mean(values: list[float]) -> float | None:
    if not values:
        return None
    return float(statistics.fmean(values))


def price_index(current: float | None, baseline: float | None) -> dict[str, Any]:
    """Current Price Index = (Current Average Price / Base Average Price) × 100."""
    if baseline is None:
        return {"index_value": None, "variation_percentage": None, "status": "missing_baseline"}
    if baseline == 0:
        return {"index_value": None, "variation_percentage": None, "status": "division_by_zero"}
    if baseline < 0 or (current is not None and current < 0):
        raise ValueError("invalid fare")
    if current is None:
        return {"index_value": None, "variation_percentage": None, "status": "empty_data"}
    variation = ((current - baseline) / baseline) * 100
    return {
        "index_value": round((current / baseline) * 100, 2),
        "variation_percentage": round(variation, 2),
        "status": "ok",
    }


def variation_percentage(current: float | None, previous: float | None) -> float | None:
    """((Current Price - Previous Price) / Previous Price) × 100."""
    if current is None or previous is None:
        return None
    if previous == 0:
        return None
    if previous < 0 or current < 0:
        raise ValueError("invalid fare")
    return round(((current - previous) / previous) * 100, 2)


def classify_trend(variation: float | None) -> str | None:
    if variation is None:
        return None
    if variation > 1.5:
        return "Rising"
    if variation < -1.5:
        return "Falling"
    return "Stable"


def weighted_index(parts: list[tuple[float, float | None]]) -> float | None:
    """Equal or explicit weights. Weights are renormalized over the parts that exist."""
    usable = [(weight, value) for weight, value in parts if value is not None and weight > 0]
    if not usable:
        return None
    total = sum(weight for weight, _ in usable)
    if total == 0:
        return None
    return round(sum((weight / total) * value for weight, value in usable), 2)


def coefficient_of_variation(values: list[float]) -> float | None:
    if len(values) < 2:
        return None
    avg = statistics.fmean(values)
    if avg == 0:
        return None
    return round((statistics.pstdev(values) / avg) * 100, 2)


def population_std(values: list[float]) -> float | None:
    if len(values) < 2:
        return None
    return round(statistics.pstdev(values), 2)


def round_fare(value: float) -> float:
    fare = max(1.0, round(value / 10.0) * 10.0)
    return float(fare)

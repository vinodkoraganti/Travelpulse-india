"""Turn loose fare rows into validated collector records."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.analytics.formulas import validate_fare


def parse_bool(value: Any) -> bool | None:
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "y", "ac"}:
        return True
    if text in {"0", "false", "no", "n", "non-ac", "nonac"}:
        return False
    return None


def parse_day(value: Any) -> str:
    text = str(value or "").strip()
    if not text:
        raise ValueError("travel_date is required")
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    raise ValueError("travel_date must be YYYY-MM-DD")


def row_from_mapping(raw: dict[str, Any], data_type: str, source_name: str) -> dict[str, Any]:
    lowered = {str(key).strip().lower().replace(" ", "_"): value for key, value in raw.items()}
    mode = str(lowered.get("transport_mode") or lowered.get("mode") or "").strip().lower()
    if mode not in {"flight", "bus"}:
        raise ValueError("transport_mode must be flight or bus")
    source_city = str(lowered.get("source_city") or lowered.get("from") or "").strip()
    destination_city = str(lowered.get("destination_city") or lowered.get("to") or "").strip()
    operator = str(lowered.get("operator") or lowered.get("airline") or "").strip()
    if not source_city or not destination_city or not operator:
        raise ValueError("source_city, destination_city, and operator are required")
    duration = lowered.get("duration_minutes", lowered.get("duration"))
    stops = lowered.get("stops")
    return {
        "source_city": source_city,
        "destination_city": destination_city,
        "transport_mode": mode,
        "operator": operator,
        "travel_date": parse_day(lowered.get("travel_date") or lowered.get("date")),
        "departure_time": str(lowered.get("departure_time") or lowered.get("departure") or "") or None,
        "arrival_time": str(lowered.get("arrival_time") or lowered.get("arrival") or "") or None,
        "duration_minutes": int(duration) if duration not in (None, "") else None,
        "fare": validate_fare(lowered.get("fare") or lowered.get("price")),
        "currency": str(lowered.get("currency") or "INR"),
        "source_name": str(lowered.get("source_name") or source_name),
        "source_url": str(lowered.get("source_url") or "") or None,
        "data_type": data_type,
        "stops": int(stops) if stops not in (None, "") else None,
        "service_class": str(lowered.get("service_class") or lowered.get("class") or "") or None,
        "is_ac": parse_bool(lowered.get("is_ac", lowered.get("ac"))),
        "layout": str(lowered.get("layout") or lowered.get("bus_type") or "") or None,
    }

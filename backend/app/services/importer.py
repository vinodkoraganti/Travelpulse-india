"""Resolve imported city and operator names onto catalog ids."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.analytics.formulas import validate_fare


def resolve_records(routes: list[dict], operators: list[dict], records: list[dict]) -> dict[str, Any]:
    route_lookup = {(row["source_city"].casefold(), row["destination_city"].casefold()): row for row in routes}
    operator_lookup = {(row["name"].casefold(), row["transport_mode"]): row for row in operators}
    resolved = []
    errors = []
    now = datetime.now().isoformat(timespec="microseconds")
    for index, record in enumerate(records, start=1):
        route = route_lookup.get((record["source_city"].casefold(), record["destination_city"].casefold()))
        operator = operator_lookup.get((record["operator"].casefold(), record["transport_mode"]))
        if route is None or operator is None:
            errors.append({"row": index, "message": "Route or operator is not in the tracked catalog"})
            continue
        try:
            fare = validate_fare(record["fare"])
        except ValueError as exc:
            errors.append({"row": index, "message": str(exc)})
            continue
        resolved.append(
            {
                "route_id": route["id"],
                "operator_id": operator["id"],
                "transport_mode": record["transport_mode"],
                "travel_date": record["travel_date"],
                "departure_time": record.get("departure_time"),
                "arrival_time": record.get("arrival_time"),
                "arrival_offset": 0,
                "duration_minutes": record.get("duration_minutes"),
                "fare": fare,
                "currency": record.get("currency") or "INR",
                "source_name": record.get("source_name") or "Import",
                "source_url": record.get("source_url"),
                "data_type": "Imported",
                "stops": record.get("stops"),
                "service_class": record.get("service_class"),
                "is_ac": record.get("is_ac"),
                "layout": record.get("layout"),
                "collected_at": now,
                "created_at": now,
            }
        )
    return {"rows": resolved, "errors": errors}

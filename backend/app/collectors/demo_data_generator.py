"""Deterministic simulated fare history for hackathon demos.

Every record produced here is marked Simulated. Nothing in this module
contacts an airline, bus operator, or booking site.
"""

from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta
from typing import Any

from app.analytics.formulas import round_fare
from app.config import CATALOG_PATH, demo_days

GENERATOR_VERSION = "1"
SOURCE_NAME = "TravelPulse Demo Generator"


def load_catalog() -> dict[str, Any]:
    return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))


def _shift_clock(hhmm: str, minutes: int) -> tuple[str, int]:
    hours, mins = [int(part) for part in hhmm.split(":")]
    total = hours * 60 + mins + minutes
    offset = total // (24 * 60)
    total %= 24 * 60
    return f"{total // 60:02d}:{total % 60:02d}", offset


def _stamp(day: date) -> str:
    stamp = datetime.combine(day, datetime.min.time()).replace(hour=8)
    now = datetime.now()
    if stamp > now:
        stamp = now
    return stamp.isoformat(timespec="seconds")


def build_dataset(days: int | None = None, end: date | None = None) -> dict[str, Any]:
    catalog = load_catalog()
    total_days = days or demo_days()
    end_day = end or date.today()
    start = end_day - timedelta(days=total_days - 1)
    rng = random.Random(42)
    operators = {item["id"]: item for item in catalog["operators"]}
    routes: list[dict[str, Any]] = []
    operator_rows: list[dict[str, Any]] = []
    prices: list[dict[str, Any]] = []
    created = datetime.now().isoformat(timespec="seconds")

    for item in catalog["operators"]:
        operator_rows.append(
            {
                "id": item["id"],
                "name": item["name"],
                "transport_mode": item["transport_mode"],
                "operator_type": item["operator_type"],
                "active": True,
            }
        )

    for route in catalog["routes"]:
        routes.append(
            {
                "id": route["id"],
                "source_city": route["source_city"],
                "source_state": route["source_state"],
                "destination_city": route["destination_city"],
                "destination_state": route["destination_state"],
                "distance_km": route["distance_km"],
                "popularity": route["popularity"],
                "active": True,
                "created_at": created,
            }
        )
        for mode, base_key, drift_key, op_key in (
            ("flight", "flight_base", "flight_drift", "flight_operators"),
            ("bus", "bus_base", "bus_drift", "bus_operators"),
        ):
            block = rng.randint(0, 25)
            for op_id in route[op_key]:
                operator = operators[op_id]
                anchor_base = route[base_key] * operator["multiplier"]
                if mode == "flight":
                    duration = max(70, int(route["distance_km"] / 750 * 60) + 40)
                else:
                    duration = max(120, int(route["distance_km"] / 48 * 60) + 25)
                stops = 1 if mode == "flight" and route["distance_km"] > 1200 and op_id == "air-india" else 0
                if stops:
                    duration += 75
                departure, _ = _shift_clock(operator["departure"], block)
                arrival, offset = _shift_clock(departure, duration)
                price = anchor_base
                for index in range(total_days):
                    day = start + timedelta(days=index)
                    weekend = day.weekday() >= 5
                    seasonal = 1.08 if mode == "flight" and weekend else 1.05 if weekend else 1.0
                    trend = (1 + route[drift_key]) ** index
                    shock = rng.uniform(-route["volatility"], route["volatility"])
                    if rng.random() < 0.05:
                        shock += rng.choice((-1, 1)) * rng.uniform(0.06, 0.12)
                    anchor = anchor_base * seasonal * trend
                    price = (price * (1 + shock)) * 0.72 + anchor * 0.28
                    price = min(anchor * 1.62, max(anchor * 0.7, price))
                    collected = _stamp(day)
                    prices.append(
                        {
                            "route_id": route["id"],
                            "operator_id": op_id,
                            "transport_mode": mode,
                            "travel_date": day.isoformat(),
                            "departure_time": departure,
                            "arrival_time": arrival,
                            "arrival_offset": offset,
                            "duration_minutes": duration,
                            "fare": round_fare(price),
                            "currency": "INR",
                            "source_name": SOURCE_NAME,
                            "source_url": None,
                            "data_type": "Simulated",
                            "stops": stops,
                            "service_class": operator["service_class"],
                            "is_ac": bool(operator["ac"]),
                            "layout": operator["layout"],
                            "collected_at": collected,
                            "created_at": collected,
                        }
                    )

    sources = [
        {
            "id": "demo-generator",
            "name": SOURCE_NAME,
            "source_type": "Demo dataset",
            "status": "active",
            "last_successful_collection": created,
            "last_error": None,
            "records_collected": len(prices),
        },
        {
            "id": "flight-collector",
            "name": "Permitted flight page collector",
            "source_type": "Allowlisted page",
            "status": "not_configured",
            "last_successful_collection": None,
            "last_error": "No permitted flight page is configured.",
            "records_collected": 0,
        },
        {
            "id": "bus-collector",
            "name": "Permitted bus page collector",
            "source_type": "Allowlisted page",
            "status": "not_configured",
            "last_successful_collection": None,
            "last_error": "No permitted bus page is configured.",
            "records_collected": 0,
        },
        {
            "id": "permitted-api",
            "name": "Permitted fare API",
            "source_type": "API",
            "status": "not_configured",
            "last_successful_collection": None,
            "last_error": "TRAVELPULSE_FARE_API_URL is not set.",
            "records_collected": 0,
        },
        {
            "id": "csv-import",
            "name": "CSV and JSON import",
            "source_type": "Import",
            "status": "ready",
            "last_successful_collection": None,
            "last_error": None,
            "records_collected": 0,
        },
    ]
    return {
        "label": "DEMO DATA — SIMULATED",
        "routes": routes,
        "operators": operator_rows,
        "prices": prices,
        "sources": sources,
        "signature": f"{GENERATOR_VERSION}:{total_days}",
    }

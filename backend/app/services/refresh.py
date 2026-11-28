"""Controlled simulated price refresh. Fares stay positive and bounded."""

from __future__ import annotations

import random
from datetime import datetime, timedelta

from app.analytics.formulas import round_fare, validate_fare
from app.collectors.demo_data_generator import SOURCE_NAME, load_catalog


def controlled_delta(rng: random.Random) -> float:
    roll = rng.random()
    if roll < 0.72:
        return rng.uniform(-0.05, 0.05)
    if roll < 0.94:
        return rng.uniform(-0.10, 0.10)
    return rng.uniform(-0.16, 0.18)


def next_fare(previous: float, anchor: float, rng: random.Random) -> float:
    previous = validate_fare(previous)
    anchor = validate_fare(anchor)
    updated = previous * (1 + controlled_delta(rng))
    low = max(1.0, anchor * 0.55)
    high = max(low, anchor * 1.9)
    return round_fare(min(high, max(low, updated)))


def build_refresh_rows(routes: list[dict], prices: list[dict]) -> list[dict]:
    catalog = load_catalog()
    route_base = {item["id"]: item for item in catalog["routes"]}
    operator_mul = {item["id"]: item["multiplier"] for item in catalog["operators"]}
    latest: dict[tuple[str, str], dict] = {}
    for row in prices:
        key = (row["route_id"], row["operator_id"])
        current = latest.get(key)
        if current is None or (row["travel_date"], row["collected_at"]) > (current["travel_date"], current["collected_at"]):
            latest[key] = row
    if not latest:
        return []
    newest = max(row["travel_date"] for row in latest.values())
    travel_date = (datetime.strptime(newest, "%Y-%m-%d").date() + timedelta(days=1)).isoformat()
    rng = random.Random(int(datetime.now().timestamp() * 1000) % 2_000_000_000)
    now = datetime.now().isoformat(timespec="seconds")
    route_ids = {route["id"] for route in routes}
    created = []
    for (route_id, operator_id), row in latest.items():
        if route_id not in route_ids or row["data_type"] == "Real":
            continue
        spec = route_base.get(route_id)
        base = None
        if spec is not None:
            base_key = "flight_base" if row["transport_mode"] == "flight" else "bus_base"
            base = spec[base_key] * operator_mul.get(operator_id, 1)
        anchor = base or row["fare"]
        fare = next_fare(row["fare"], anchor, rng)
        created.append(
            {
                **{key: row[key] for key in row if key not in {"id", "fare", "travel_date", "collected_at", "created_at", "data_type", "source_name"}},
                "route_id": route_id,
                "operator_id": operator_id,
                "fare": fare,
                "travel_date": travel_date,
                "collected_at": now,
                "created_at": now,
                "data_type": "Simulated",
                "source_name": SOURCE_NAME,
                "source_url": None,
                "currency": row.get("currency") or "INR",
            }
        )
    return created

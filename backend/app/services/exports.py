"""CSV downloads built from the same analytics used by the dashboard."""

from __future__ import annotations

import io

import pandas as pd


def to_csv(rows: list[dict], columns: list[str]) -> str:
    frame = pd.DataFrame(rows, columns=columns)
    buffer = io.StringIO()
    frame.to_csv(buffer, index=False)
    return buffer.getvalue()


PRICE_COLUMNS = ["route", "transport_mode", "operator", "price", "travel_date", "collection_date", "source", "data_type"]


def price_export(routes: list[dict], operators: list[dict], prices: list[dict], latest_only: bool) -> str:
    route_map = {row["id"]: row for row in routes}
    operator_map = {row["id"]: row for row in operators}
    chosen = prices
    if latest_only:
        best: dict[tuple, dict] = {}
        for row in prices:
            key = (row["route_id"], row["operator_id"])
            current = best.get(key)
            if current is None or (row["travel_date"], row["collected_at"]) > (current["travel_date"], current["collected_at"]):
                best[key] = row
        chosen = list(best.values())
    exported = []
    for row in chosen:
        route = route_map.get(row["route_id"])
        operator = operator_map.get(row["operator_id"])
        if route is None or operator is None:
            continue
        exported.append(
            {
                "route": f"{route['source_city']} -> {route['destination_city']}",
                "transport_mode": row["transport_mode"],
                "operator": operator["name"],
                "price": row["fare"],
                "travel_date": row["travel_date"],
                "collection_date": row["collected_at"],
                "source": row["source_name"],
                "data_type": row["data_type"],
            }
        )
    return to_csv(exported, PRICE_COLUMNS)

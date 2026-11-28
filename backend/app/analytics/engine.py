"""Travel Price Index and dashboard analytics computed from stored fares."""

from __future__ import annotations

from datetime import datetime

from app.analytics.formulas import (
    classify_trend,
    coefficient_of_variation,
    mean,
    price_index,
    variation_percentage,
    weighted_index,
)
from app.config import DATA_LABELS, RANGE_DAYS
from app.services.insights import generate_insights, route_insights

BASELINE_DAYS = 14
MIN_BASELINE_DAYS = 7
RANGE_LABELS = {"7d": "7-day", "30d": "30-day", "90d": "90-day", "6m": "6-month", "1y": "1-year"}
METHODOLOGY = (
    "Each mode index is current average fare divided by the baseline average, multiplied by 100. "
    "The baseline is the mean fare on the first 14 observed days for that same route and mode. "
    "The current value is the average fare on the latest observed day. "
    "A route index is the equal-weighted average of its flight and bus indices. "
    "The overall Travel Price Index is the equal-weighted average of route indices. "
    "Passenger volumes are not in this dataset, so weights are equal and stated as such. "
    "Comparisons do not mix a route's flight fares into its bus baseline."
)
LIMITATIONS = (
    "This index covers only the tracked sample routes and operators. It is not an official inflation statistic, "
    "does not adjust for aircraft or bus type mix beyond the recorded service, and the bundled dataset is simulated. "
    "A missing baseline, a zero baseline, or fewer than 7 observations leaves the index undefined."
)


def _round(value: float | None) -> float | None:
    if value is None:
        return None
    return round(value, 2)


def _index_block(current: float | None, baseline: float | None) -> dict:
    if baseline is None and current is None:
        result = {"index_value": None, "variation_percentage": None, "status": "empty_data"}
    elif baseline is None:
        result = {"index_value": None, "variation_percentage": None, "status": "missing_baseline"}
    else:
        result = price_index(current, baseline)
    trend = None if result["variation_percentage"] is None else classify_trend(result["variation_percentage"])
    return {
        "baseline_price": _round(baseline),
        "current_average_price": _round(current),
        "index_value": result["index_value"],
        "variation_percentage": result["variation_percentage"],
        "trend": trend,
        "status": result["status"],
    }


def _baseline(values: list[float]) -> float | None:
    if len(values) < MIN_BASELINE_DAYS:
        return None
    return mean(values[:BASELINE_DAYS])


def build_panel(routes: list[dict], operators: list[dict], prices: list[dict]) -> dict:
    route_map = {row["id"]: row for row in routes}
    operator_map = {row["id"]: row for row in operators}
    grouped: dict[tuple, list[float]] = {}
    counts: dict[tuple, int] = {}
    dates: set[str] = set()
    for row in prices:
        key = (row["route_id"], row["transport_mode"], row["travel_date"])
        grouped.setdefault(key, []).append(float(row["fare"]))
        counts[key] = counts.get(key, 0) + 1
        dates.add(row["travel_date"])
    daily = {}
    for key, fares in grouped.items():
        daily[key] = {"avg": round(sum(fares) / len(fares), 2), "min": min(fares), "max": max(fares), "n": counts[key]}
    ordered = sorted(dates)
    series: dict[tuple, list[dict]] = {}
    baselines: dict[tuple, float | None] = {}
    for route in routes:
        for mode in ("flight", "bus"):
            points = []
            for day in ordered:
                rec = daily.get((route["id"], mode, day))
                if rec:
                    points.append({"date": day, "avg": rec["avg"], "min": rec["min"], "max": rec["max"]})
            series[(route["id"], mode)] = points
            baselines[(route["id"], mode)] = _baseline([point["avg"] for point in points])
    return {
        "routes": route_map,
        "operators": operator_map,
        "prices": prices,
        "daily": daily,
        "dates": ordered,
        "series": series,
        "baselines": baselines,
    }


def _window(dates: list[str], range_key: str) -> tuple[list[str], str | None]:
    days = RANGE_DAYS.get(range_key, 30)
    if len(dates) <= days:
        note = None
        if dates and len(dates) < days:
            note = (
                f"The dataset currently contains {len(dates)} days. "
                f"The {RANGE_LABELS.get(range_key, range_key)} view shows the available history, not a full period."
            )
        return dates, note
    return dates[-days:], None


def _mode_on(mode: str, selected: str) -> bool:
    return selected == "all" or mode == selected


def _day_index(panel: dict, route_id: str, mode: str, day: str) -> float | None:
    rec = panel["daily"].get((route_id, mode, day))
    baseline = panel["baselines"].get((route_id, mode))
    if rec is None:
        return None
    return price_index(rec["avg"], baseline)["index_value"]


def _national(panel: dict, day: str, mode: str) -> float | None:
    values = []
    for route_id in panel["routes"]:
        value = _day_index(panel, route_id, mode, day)
        if value is not None:
            values.append(value)
    return _round(mean(values))


def _overall_on(panel: dict, day: str) -> float | None:
    return weighted_index([(1, _national(panel, day, "flight")), (1, _national(panel, day, "bus"))])


def _composite_index(panel: dict, route_id: str, day: str) -> float | None:
    return weighted_index([(1, _day_index(panel, route_id, "flight", day)), (1, _day_index(panel, route_id, "bus", day))])


def _composite_avg(panel: dict, route_id: str, day: str, mode: str) -> float | None:
    values = []
    for item in ("flight", "bus"):
        if not _mode_on(item, mode):
            continue
        rec = panel["daily"].get((route_id, item, day))
        if rec:
            values.append(rec["avg"])
    return mean(values)


def _data_type(prices: list[dict]) -> str:
    kinds = {row["data_type"] for row in prices}
    if not kinds or kinds == {"Simulated"}:
        return "Simulated"
    if kinds == {"Real"}:
        return "Real"
    if kinds == {"Imported"}:
        return "Imported"
    return "Mixed"


def _freshness(stamp: str | None) -> str:
    if not stamp:
        return "No collections yet"
    parsed = datetime.fromisoformat(stamp)
    hours = (datetime.now() - parsed).total_seconds() / 3600
    if hours < 1:
        return "Updated less than an hour ago"
    if hours < 48:
        return f"Updated {int(hours)} hours ago"
    return f"Updated {int(hours // 24)} days ago"


def _kpi(value, change, trend, sparkline, hint) -> dict:
    return {"value": value, "change": change, "trend": trend, "sparkline": sparkline, "hint": hint}


def _route_stat(panel: dict, route: dict, window: list[str], mode: str, typical: float | None = None) -> dict:
    last = window[-1] if window else None
    flight_points = [point["avg"] for point in panel["series"][(route["id"], "flight")] if point["date"] in set(window)]
    bus_points = [point["avg"] for point in panel["series"][(route["id"], "bus")] if point["date"] in set(window)]
    flight_block = _index_block(panel["daily"].get((route["id"], "flight", last), {}).get("avg") if last else None, panel["baselines"].get((route["id"], "flight")))
    bus_block = _index_block(panel["daily"].get((route["id"], "bus", last), {}).get("avg") if last else None, panel["baselines"].get((route["id"], "bus")))
    if mode == "flight":
        composite = flight_block["index_value"]
        variation = flight_block["variation_percentage"]
    elif mode == "bus":
        composite = bus_block["index_value"]
        variation = bus_block["variation_percentage"]
    else:
        composite = weighted_index([(1, flight_block["index_value"]), (1, bus_block["index_value"])])
        variation = None if composite is None else round(composite - 100, 2)
    composites = []
    mode_values = []
    for day in window:
        if mode == "all":
            value = _composite_avg(panel, route["id"], day, "all")
        else:
            rec = panel["daily"].get((route["id"], mode, day))
            value = None if rec is None else rec["avg"]
        if value is not None:
            composites.append(value)
            mode_values.append(value)
    volatility = coefficient_of_variation(mode_values)
    flight_avg = None if last is None else panel["daily"].get((route["id"], "flight", last), {}).get("avg")
    bus_avg = None if last is None else panel["daily"].get((route["id"], "bus", last), {}).get("avg")
    if mode == "flight":
        cheapest_mode, cheapest = "flight", flight_avg
    elif mode == "bus":
        cheapest_mode, cheapest = "bus", bus_avg
    elif flight_avg is None:
        cheapest_mode, cheapest = ("bus", bus_avg) if bus_avg is not None else (None, None)
    elif bus_avg is None or flight_avg <= bus_avg:
        cheapest_mode, cheapest = "flight", flight_avg
    else:
        cheapest_mode, cheapest = "bus", bus_avg
    spark = []
    for day in window[-14:]:
        if mode == "flight":
            point = _day_index(panel, route["id"], "flight", day)
        elif mode == "bus":
            point = _day_index(panel, route["id"], "bus", day)
        else:
            point = _composite_index(panel, route["id"], day)
        if point is not None:
            spark.append(point)
    relevant = [row for row in panel["prices"] if row["route_id"] == route["id"] and _mode_on(row["transport_mode"], mode)]
    types = {row["data_type"] for row in relevant}
    data_type = "Mixed" if len(types) > 1 else (next(iter(types)) if types else "Simulated")
    flight_names = sorted({panel["operators"][row["operator_id"]]["name"] for row in relevant if row["transport_mode"] == "flight" and row["operator_id"] in panel["operators"]})
    bus_names = sorted({panel["operators"][row["operator_id"]]["name"] for row in relevant if row["transport_mode"] == "bus" and row["operator_id"] in panel["operators"]})
    return {
        "id": route["id"],
        "source_city": route["source_city"],
        "source_state": route["source_state"],
        "destination_city": route["destination_city"],
        "destination_state": route["destination_state"],
        "distance_km": route["distance_km"],
        "popularity": route.get("popularity") or 0,
        "label": f"{route['source_city']} → {route['destination_city']}",
        "flight_avg": flight_avg,
        "bus_avg": bus_avg,
        "flight_index": flight_block["index_value"],
        "bus_index": bus_block["index_value"],
        "flight_variation": flight_block["variation_percentage"],
        "bus_variation": bus_block["variation_percentage"],
        "flight_block": flight_block,
        "bus_block": bus_block,
        "composite_index": composite,
        "composite_variation": variation,
        "variation": variation,
        "trend": None if variation is None else classify_trend(variation),
        "volatility": volatility,
        "typical_volatility": typical,
        "cheapest_mode": cheapest_mode,
        "cheapest_fare": cheapest,
        "sparkline": spark,
        "flight_mean": _round(mean(flight_points)),
        "bus_mean": _round(mean(bus_points)),
        "mean_composite": _round(mean(composites)),
        "latest_composite": None if not composites else composites[-1],
        "last_updated": max((row["collected_at"] for row in relevant), default=None),
        "data_type": data_type,
        "flight_operators": flight_names,
        "bus_operators": bus_names,
        "observations": len(relevant),
    }


def _series_change(values: list[float | None]) -> float | None:
    usable = [value for value in values if value is not None]
    if len(usable) < 2:
        return None
    return variation_percentage(usable[-1], usable[0])


def build_dashboard(routes, operators, prices, sources, range_key: str, mode: str, database: str) -> dict:
    panel = build_panel(routes, operators, prices)
    window, note = _window(panel["dates"], range_key)
    data_type = _data_type(prices)
    index_trend = []
    fare_comparison = []
    flight_series = []
    bus_series = []
    overall_series = []
    for day in window:
        flight = _national(panel, day, "flight")
        bus = _national(panel, day, "bus")
        overall = weighted_index([(1, flight), (1, bus)])
        flight_fare = _round(mean([panel["daily"][(route_id, "flight", day)]["avg"] for route_id in panel["routes"] if (route_id, "flight", day) in panel["daily"]]))
        bus_fare = _round(mean([panel["daily"][(route_id, "bus", day)]["avg"] for route_id in panel["routes"] if (route_id, "bus", day) in panel["daily"]]))
        index_trend.append({"date": day, "flight": flight, "bus": bus, "overall": overall})
        fare_comparison.append({"date": day, "flight": flight_fare, "bus": bus_fare})
        flight_series.append(flight)
        bus_series.append(bus)
        overall_series.append(overall)
    active_series = flight_series if mode == "flight" else bus_series if mode == "bus" else overall_series
    latest_overall = next((value for value in reversed(overall_series) if value is not None), None)
    latest_flight = next((value for value in reversed(flight_series) if value is not None), None)
    latest_bus = next((value for value in reversed(bus_series) if value is not None), None)
    stats = [_route_stat(panel, route, window, mode) for route in routes]
    vols = [row["volatility"] for row in stats if row["volatility"] is not None]
    typical = _round(mean(vols))
    for row in stats:
        row["typical_volatility"] = typical
    insights = generate_insights(
        stats,
        {"index": latest_overall if mode == "all" else latest_flight if mode == "flight" else latest_bus, "variation": None if (latest_overall if mode == "all" else latest_flight if mode == "flight" else latest_bus) is None else round((latest_overall if mode == "all" else latest_flight if mode == "flight" else latest_bus) - 100, 2), "trend": classify_trend(None if (latest_overall if mode == "all" else latest_flight if mode == "flight" else latest_bus) is None else round((latest_overall if mode == "all" else latest_flight if mode == "flight" else latest_bus) - 100, 2))},
        data_type,
    )
    focus = latest_overall if mode == "all" else latest_flight if mode == "flight" else latest_bus
    focus_change = _series_change(active_series)
    week_index = active_series[-8] if len([item for item in active_series if item is not None]) >= 8 and len(active_series) >= 8 else None
    # weekly uses the value 7 positions back when present
    back = active_series[-8] if len(active_series) >= 8 else None
    current_focus = next((value for value in reversed(active_series) if value is not None), None)
    weekly = variation_percentage(current_focus, back) if back is not None and current_focus is not None else None
    days = RANGE_DAYS.get(range_key, 30)
    prev_dates = panel["dates"][-2 * days : -days] if len(panel["dates"]) > days else []
    window_set = set(window)

    def count_dates(selected: list[str]) -> int:
        chosen = set(selected)
        total = 0
        for (route_id, item_mode, day), rec in panel["daily"].items():
            if day in chosen and _mode_on(item_mode, mode):
                total += rec["n"]
        return total

    record_count = count_dates(window)
    previous_count = count_dates(prev_dates)
    cheapest = sorted([row for row in stats if row["cheapest_fare"] is not None], key=lambda row: row["cheapest_fare"])[:5]
    volatile = sorted([row for row in stats if row["volatility"] is not None], key=lambda row: row["volatility"], reverse=True)[:5]
    updates = _recent(panel, mode)
    last_updated = max((row["collected_at"] for row in prices), default=None)
    base_dates = panel["dates"][:BASELINE_DAYS]
    active_sources = [source for source in sources if source.get("status") not in {None}]
    return {
        "mode": "demo" if database == "sqlite" else "supabase",
        "database": database,
        "demo_mode": data_type != "Real",
        "data_type": data_type,
        "data_label": DATA_LABELS.get(data_type, data_type),
        "methodology": METHODOLOGY,
        "limitations": LIMITATIONS,
        "weighting": "equal",
        "baseline": {
            "days": BASELINE_DAYS,
            "start": base_dates[0] if base_dates else None,
            "end": base_dates[-1] if base_dates else None,
            "description": "First 14 observed days for each route and mode. Index base is 100.",
        },
        "as_of": window[-1] if window else None,
        "filters": {"range": range_key, "mode": mode},
        "coverage_note": note,
        "kpis": {
            "overall_index": _kpi(focus if mode != "all" else latest_overall, focus_change if mode != "all" else _series_change(overall_series), classify_trend(None if (focus if mode != "all" else latest_overall) is None else round((focus if mode != "all" else latest_overall) - 100, 2)), [value for value in (active_series if mode != "all" else overall_series) if value is not None], "Equal-weighted index across tracked routes. 100 matches the baseline period."),
            "flight_index": _kpi(latest_flight, _series_change(flight_series), classify_trend(None if latest_flight is None else round(latest_flight - 100, 2)), [value for value in flight_series if value is not None], "Average of route flight indices. Each route uses its own flight baseline."),
            "bus_index": _kpi(latest_bus, _series_change(bus_series), classify_trend(None if latest_bus is None else round(latest_bus - 100, 2)), [value for value in bus_series if value is not None], "Average of route bus indices. Each route uses its own bus baseline."),
            "weekly_change": _kpi(weekly, weekly, classify_trend(weekly), [value for value in active_series[-8:] if value is not None], "Percent change in the selected index versus seven observed days earlier."),
            "routes_tracked": _kpi(len(routes), 0, "Stable", [], "Active routes in the catalog. The sample includes the hackathon city pairs."),
            "records": _kpi(record_count, variation_percentage(record_count, previous_count) if previous_count else None, "Stable", [], "Fare observations whose travel date falls in the selected range."),
        },
        "index_trend": index_trend,
        "fare_comparison": fare_comparison,
        "cheapest_routes": [
            {"route_id": row["id"], "label": row["label"], "flight_avg": row["flight_avg"], "bus_avg": row["bus_avg"], "cheapest_mode": row["cheapest_mode"], "fare": row["cheapest_fare"], "variation": row["variation"], "index": row["composite_index"]}
            for row in cheapest
        ],
        "volatile_routes": [
            {"route_id": row["id"], "label": row["label"], "volatility": row["volatility"], "variation": row["variation"], "mode": mode}
            for row in volatile
        ],
        "recent_updates": updates,
        "insights": insights,
        "collection": {
            "last_updated": last_updated,
            "sources": len(active_sources),
            "status": "Demo Mode" if database == "sqlite" or data_type != "Real" else "Connected",
            "freshness": _freshness(last_updated),
            "data_type": data_type,
            "data_label": DATA_LABELS.get(data_type, data_type),
            "records": len(prices),
            "active_sources": sum(1 for source in sources if source.get("status") in {"active", "ready", "ok"}),
        },
    }


def _recent(panel: dict, mode: str) -> list[dict]:
    grouped: dict[tuple, list] = {}
    for row in panel["prices"]:
        if not _mode_on(row["transport_mode"], mode):
            continue
        grouped.setdefault((row["route_id"], row["operator_id"]), []).append(row)
    updates = []
    for rows in grouped.values():
        rows.sort(key=lambda item: (item["travel_date"], item["collected_at"]))
        current = rows[-1]
        previous = rows[-2] if len(rows) > 1 else None
        route = panel["routes"].get(current["route_id"])
        operator = panel["operators"].get(current["operator_id"])
        if route is None or operator is None:
            continue
        updates.append(
            {
                "route_id": route["id"],
                "route": f"{route['source_city']} → {route['destination_city']}",
                "operator": operator["name"],
                "mode": current["transport_mode"],
                "previous": None if previous is None else previous["fare"],
                "current": current["fare"],
                "change": variation_percentage(current["fare"], None if previous is None else previous["fare"]),
                "collected_at": current["collected_at"],
                "travel_date": current["travel_date"],
                "source_name": current["source_name"],
                "data_type": current["data_type"],
            }
        )
    updates.sort(key=lambda item: item["collected_at"], reverse=True)
    return updates[:8]


def route_summaries(routes, operators, prices, travel_date: str | None, mode: str) -> list[dict]:
    panel = build_panel(routes, operators, prices)
    dates = [day for day in panel["dates"] if travel_date is None or day <= travel_date]
    if travel_date and travel_date not in panel["dates"]:
        dates = [day for day in panel["dates"] if day <= travel_date]
    window = dates or panel["dates"]
    stats = [_route_stat(panel, route, window, mode) for route in routes]
    vols = [row["volatility"] for row in stats if row["volatility"] is not None]
    typical = mean(vols)
    for row in stats:
        row["typical_volatility"] = _round(typical)
    return stats


def build_index(routes, operators, prices, range_key: str) -> dict:
    panel = build_panel(routes, operators, prices)
    window, note = _window(panel["dates"], range_key)
    dash = build_dashboard(routes, operators, prices, [], range_key, "all", "sqlite")
    route_rows = []
    stored = []
    for route in routes:
        stat = next(item for item in route_summaries(routes, operators, prices, None, "all") if item["id"] == route["id"])
        route_rows.append(
            {
                "route_id": route["id"],
                "label": stat["label"],
                "source_city": route["source_city"],
                "destination_city": route["destination_city"],
                "flight": stat["flight_block"],
                "bus": stat["bus_block"],
                "overall": {
                    "baseline_price": None,
                    "current_average_price": stat["latest_composite"],
                    "index_value": stat["composite_index"],
                    "variation_percentage": stat["composite_variation"],
                    "trend": stat["trend"],
                    "status": "ok" if stat["composite_index"] is not None else "missing_baseline",
                },
            }
        )
        for mode, block in (("flight", stat["flight_block"]), ("bus", stat["bus_block"])):
            stored.append(
                {
                    "route_id": route["id"],
                    "transport_mode": mode,
                    "baseline_price": block["baseline_price"],
                    "current_average_price": block["current_average_price"],
                    "index_value": block["index_value"],
                    "variation_percentage": block["variation_percentage"],
                    "calculated_at": datetime.now().isoformat(timespec="seconds"),
                }
            )
    return {
        "methodology": METHODOLOGY,
        "limitations": LIMITATIONS,
        "weighting": "equal",
        "baseline": dash["baseline"],
        "as_of": dash["as_of"],
        "coverage_note": note,
        "filters": {"range": range_key},
        "overall": dash["kpis"]["overall_index"],
        "flight": dash["kpis"]["flight_index"],
        "bus": dash["kpis"]["bus_index"],
        "index_trend": dash["index_trend"],
        "routes": route_rows,
        "stored_rows": stored,
        "data_label": dash["data_label"],
        "data_type": dash["data_type"],
    }


def _operator_series(prices: list[dict], route_id: str, operator_id: str) -> list[dict]:
    grouped: dict[str, list[float]] = {}
    for row in prices:
        if row["route_id"] == route_id and row["operator_id"] == operator_id:
            grouped.setdefault(row["travel_date"], []).append(float(row["fare"]))
    return [{"date": day, "avg": round(sum(values) / len(values), 2)} for day, values in sorted(grouped.items())]


def build_trends(routes, operators, prices, route_id: str | None, mode: str, operator_id: str | None, range_key: str) -> dict:
    panel = build_panel(routes, operators, prices)
    route = panel["routes"].get(route_id) if route_id else (routes[0] if routes else None)
    if route is None:
        return {"insufficient": True, "message": "Add a route before viewing price trends.", "route": None}
    window, note = _window(panel["dates"], range_key)
    window_set = set(window)
    if operator_id:
        points = [point for point in _operator_series(prices, route["id"], operator_id) if point["date"] in window_set]
        baseline = _baseline([point["avg"] for point in _operator_series(prices, route["id"], operator_id)])
        fare_trend = []
        for point in points:
            block = price_index(point["avg"], baseline)
            fare_trend.append({"date": point["date"], "fare": point["avg"], "index": block["index_value"]})
    else:
        fare_trend = []
        for day in window:
            if mode == "all":
                fare = _composite_avg(panel, route["id"], day, "all")
                index = _composite_index(panel, route["id"], day)
            else:
                rec = panel["daily"].get((route["id"], mode, day))
                fare = None if rec is None else rec["avg"]
                index = _day_index(panel, route["id"], mode, day)
            if fare is not None:
                fare_trend.append({"date": day, "fare": round(fare, 2), "index": index})
    index_trend = [{"date": day, "flight": _day_index(panel, route["id"], "flight", day), "bus": _day_index(panel, route["id"], "bus", day), "overall": _composite_index(panel, route["id"], day)} for day in window]
    comparison = []
    for day in window:
        flight = panel["daily"].get((route["id"], "flight", day))
        bus = panel["daily"].get((route["id"], "bus", day))
        comparison.append({"date": day, "flight": None if flight is None else flight["avg"], "bus": None if bus is None else bus["avg"]})
    fares = [point["fare"] for point in fare_trend]
    stats = _pandas_stats(fares)
    stats["volatility"] = coefficient_of_variation(fares)
    stats["change"] = variation_percentage(fares[-1], fares[0]) if len(fares) >= 2 else None
    if fare_trend:
        low = min(fare_trend, key=lambda point: point["fare"])
        high = max(fare_trend, key=lambda point: point["fare"])
        stats["cheapest_period"] = {"date": low["date"], "fare": low["fare"]}
        stats["expensive_period"] = {"date": high["date"], "fare": high["fare"]}
    else:
        stats["cheapest_period"] = None
        stats["expensive_period"] = None
    variation = []
    for previous, current in zip(fare_trend, fare_trend[1:]):
        variation.append({"date": current["date"], "change": variation_percentage(current["fare"], previous["fare"])})
    latest = window[-1] if window else None
    chosen = []
    seen = set()
    for row in sorted(prices, key=lambda item: (item["travel_date"], item["collected_at"])):
        if row["route_id"] != route["id"] or row["travel_date"] != latest:
            continue
        if not _mode_on(row["transport_mode"], mode):
            continue
        if operator_id and row["operator_id"] != operator_id:
            continue
        seen_key = row["operator_id"]
        chosen = [item for item in chosen if item["operator_id"] != seen_key]
        operator = panel["operators"].get(row["operator_id"])
        chosen.append(
            {
                "operator_id": row["operator_id"],
                "operator": None if operator is None else operator["name"],
                "mode": row["transport_mode"],
                "fare": row["fare"],
                "service_class": row.get("service_class"),
                "is_ac": bool(row.get("is_ac")),
                "layout": row.get("layout"),
                "data_type": row["data_type"],
                "source_name": row["source_name"],
            }
        )
        seen.add(seen_key)
    available_ops = []
    op_ids = {row["operator_id"] for row in prices if row["route_id"] == route["id"] and _mode_on(row["transport_mode"], mode)}
    for op_id in sorted(op_ids):
        operator = panel["operators"].get(op_id)
        if operator:
            available_ops.append({"id": op_id, "name": operator["name"], "transport_mode": operator["transport_mode"]})
    insufficient = len(fare_trend) < 2
    return {
        "route": {"id": route["id"], "label": f"{route['source_city']} → {route['destination_city']}", "source_city": route["source_city"], "destination_city": route["destination_city"], "distance_km": route["distance_km"]},
        "filters": {"range": range_key, "mode": mode, "operator_id": operator_id},
        "coverage_note": note,
        "insufficient": insufficient,
        "message": "Not enough historical observations in the selected range to compute this chart." if insufficient else None,
        "stats": stats,
        "fare_trend": fare_trend,
        "index_trend": index_trend,
        "comparison": comparison,
        "operators": chosen,
        "operator_options": available_ops,
        "variation": variation,
        "distribution": _distribution(fares),
        "data_label": DATA_LABELS.get(_data_type(prices), "DEMO DATA — SIMULATED"),
        "data_type": _data_type(prices),
    }


def build_route_detail(routes, operators, prices, route_id: str, range_key: str, mode: str) -> dict | None:
    panel = build_panel(routes, operators, prices)
    route = panel["routes"].get(route_id)
    if route is None:
        return None
    window, note = _window(panel["dates"], range_key)
    peers = [_route_stat(panel, item, window, "all") for item in routes]
    typical = mean([row["volatility"] for row in peers if row["volatility"] is not None])
    stat = next(row for row in peers if row["id"] == route_id)
    stat["typical_volatility"] = _round(typical)
    trends = build_trends(routes, operators, prices, route_id, mode, None, range_key)
    relevant = [row for row in prices if row["route_id"] == route_id and _mode_on(row["transport_mode"], mode)]
    fares = [float(row["fare"]) for row in relevant if row["travel_date"] in set(window)]
    spread = _pandas_stats(fares)
    return {
        "route": stat,
        "coverage_note": note,
        "methodology": METHODOLOGY,
        "insights": route_insights(stat),
        "history": trends["fare_trend"],
        "index_trend": trends["index_trend"],
        "comparison": trends["comparison"],
        "operators": trends["operators"],
        "stats": {**spread, "volatility": stat["volatility"], "change": stat["variation"]},
        "data_type": stat["data_type"],
        "data_label": DATA_LABELS.get(stat["data_type"], stat["data_type"]),
        "last_updated": stat["last_updated"],
        "filters": {"range": range_key, "mode": mode},
    }


def build_volatility(routes, operators, prices, range_key: str, mode: str) -> dict:
    panel = build_panel(routes, operators, prices)
    window, note = _window(panel["dates"], range_key)
    rows = [_route_stat(panel, route, window, mode) for route in routes]
    rows = [row for row in rows if row["volatility"] is not None]
    rows.sort(key=lambda row: row["volatility"], reverse=True)
    return {
        "coverage_note": note,
        "filters": {"range": range_key, "mode": mode},
        "routes": [
            {"route_id": row["id"], "label": row["label"], "volatility": row["volatility"], "variation": row["variation"], "flight_avg": row["flight_avg"], "bus_avg": row["bus_avg"], "data_type": row["data_type"]}
            for row in rows
        ],
        "data_label": DATA_LABELS.get(_data_type(prices), "DEMO DATA — SIMULATED"),
    }


def compare_fares(routes, operators, prices, source: str, destination: str, travel_date: str | None, mode: str, passengers: int) -> dict:
    panel = build_panel(routes, operators, prices)

    def matches(route: dict, origin: str, dest: str) -> bool:
        return route["source_city"].casefold() == origin.casefold() and route["destination_city"].casefold() == dest.casefold()

    route = next((item for item in routes if matches(item, source, destination)), None)
    reverse = next((item for item in routes if matches(item, destination, source)), None)
    if route is None:
        return {
            "route": None,
            "message": "That city pair is not in the tracked catalog.",
            "suggestion": None if reverse is None else {"route_id": reverse["id"], "from": reverse["source_city"], "to": reverse["destination_city"]},
            "flights": [],
            "buses": [],
            "summary": None,
            "chart": [],
            "data_label": DATA_LABELS["Simulated"],
            "data_type": _data_type(prices),
        }
    dates = [day for day in panel["dates"] if any(key[0] == route["id"] and key[2] == day for key in panel["daily"])]
    if travel_date and travel_date in dates:
        chosen = travel_date
    elif travel_date:
        earlier = [day for day in dates if day <= travel_date]
        chosen = earlier[-1] if earlier else (dates[-1] if dates else None)
    else:
        chosen = dates[-1] if dates else None
    rows = [row for row in prices if row["route_id"] == route["id"] and row["travel_date"] == chosen and _mode_on(row["transport_mode"], mode)]
    latest: dict[tuple, dict] = {}
    for row in rows:
        key = (row["operator_id"], row["departure_time"])
        current = latest.get(key)
        if current is None or row["collected_at"] >= current["collected_at"]:
            latest[key] = row
    flights = []
    buses = []
    for row in latest.values():
        operator = panel["operators"].get(row["operator_id"], {})
        item = {
            "id": row.get("id"),
            "operator": operator.get("name", row["operator_id"]),
            "operator_id": row["operator_id"],
            "departure": row.get("departure_time"),
            "arrival": row.get("arrival_time"),
            "arrival_offset": row.get("arrival_offset") or 0,
            "duration_minutes": row.get("duration_minutes"),
            "fare": row["fare"],
            "total_fare": round(row["fare"] * passengers, 2),
            "stops": row.get("stops"),
            "service_class": row.get("service_class"),
            "is_ac": bool(row.get("is_ac")),
            "layout": row.get("layout"),
            "source_name": row["source_name"],
            "data_type": row["data_type"],
            "collected_at": row["collected_at"],
            "currency": row.get("currency") or "INR",
            "mode": row["transport_mode"],
        }
        if row["transport_mode"] == "flight":
            flights.append(item)
        else:
            buses.append(item)
    flights.sort(key=lambda item: item["fare"])
    buses.sort(key=lambda item: item["fare"])

    def avg(items: list[dict]) -> float | None:
        return _round(mean([item["fare"] for item in items]))

    flight_avg = avg(flights)
    bus_avg = avg(buses)
    difference = None if flight_avg is None or bus_avg is None else round(flight_avg - bus_avg, 2)
    percent = None if not flight_avg or bus_avg is None else round((flight_avg - bus_avg) / flight_avg * 100, 2)
    if flight_avg is None and bus_avg is None:
        best = None
    elif flight_avg is None:
        best = "bus"
    elif bus_avg is None:
        best = "flight"
    else:
        best = "bus" if bus_avg <= flight_avg else "flight"
    chart = [{"name": item["operator"], "fare": item["fare"], "mode": "flight"} for item in flights] + [{"name": item["operator"], "fare": item["fare"], "mode": "bus"} for item in buses]
    return_note = "Return fares are shown only when the reverse city pair is in the tracked catalog."
    if reverse is None:
        return_note = "The reverse direction is not in the tracked catalog, so a return fare is not estimated."
    return {
        "route": {"id": route["id"], "label": f"{route['source_city']} → {route['destination_city']}", "source_city": route["source_city"], "destination_city": route["destination_city"], "distance_km": route["distance_km"], "source_state": route["source_state"], "destination_state": route["destination_state"]},
        "message": None,
        "suggestion": None if reverse is None else {"route_id": reverse["id"], "from": reverse["source_city"], "to": reverse["destination_city"]},
        "travel_date": travel_date,
        "matched_date": chosen,
        "passengers": passengers,
        "flights": flights,
        "buses": buses,
        "summary": {
            "cheapest_flight": flights[0]["fare"] if flights else None,
            "cheapest_bus": buses[0]["fare"] if buses else None,
            "average_flight": flight_avg,
            "average_bus": bus_avg,
            "highest_flight": flights[-1]["fare"] if flights else None,
            "highest_bus": buses[-1]["fare"] if buses else None,
            "price_difference": difference,
            "percentage_difference": percent,
            "best_value_mode": best,
        },
        "chart": chart,
        "return_note": return_note,
        "data_type": _data_type(rows or prices),
        "data_label": DATA_LABELS.get(_data_type(rows or prices), "DEMO DATA — SIMULATED"),
    }


def _pandas_stats(values: list[float]) -> dict:
    if not values:
        return {"average": None, "minimum": None, "maximum": None, "median": None, "std": None}
    import pandas as pd

    series = pd.Series(values, dtype="float64")
    std = float(series.std(ddof=0)) if len(series) > 1 else None
    return {
        "average": round(float(series.mean()), 2),
        "minimum": round(float(series.min()), 2),
        "maximum": round(float(series.max()), 2),
        "median": round(float(series.median()), 2),
        "std": None if std is None else round(std, 2),
    }


def _distribution(values: list[float]) -> list[dict]:
    if not values:
        return []
    import pandas as pd

    series = pd.Series(values, dtype="float64")
    if int(series.nunique()) == 1:
        return [{"label": str(int(series.iloc[0])), "count": int(len(series))}]
    bins = min(8, max(1, int(series.nunique())))
    grouped = series.groupby(pd.cut(series, bins=bins), observed=False).count()
    rows = []
    for interval, count in grouped.items():
        if count:
            rows.append({"label": f"{int(interval.left)}–{int(interval.right)}", "count": int(count)})
    return rows

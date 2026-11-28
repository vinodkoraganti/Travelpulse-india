"""Rule-based insights. Every sentence is filled from computed analytics."""

from __future__ import annotations

from datetime import datetime


def _route_name(row: dict) -> str:
    return f"{row['source_city']}–{row['destination_city']}"


def _insight(category: str, severity: str, title: str, description: str, route: dict | None, now: str) -> dict:
    return {
        "route_id": None if route is None else route["id"],
        "route": None if route is None else _route_name(route),
        "category": category,
        "title": title,
        "description": description,
        "severity": severity,
        "generated_at": now,
    }


def _severity(abs_change: float) -> str:
    if abs_change >= 12:
        return "high"
    if abs_change >= 6:
        return "medium"
    return "low"


def generate_insights(route_stats: list[dict], overall: dict, data_type: str) -> list[dict]:
    now = datetime.now().isoformat(timespec="seconds")
    rows: list[dict] = []
    if data_type != "Real":
        rows.append(
            _insight(
                "Data Quality",
                "info",
                "This view is using sample data" if data_type != "Imported" else "This view includes imported rows",
                "DEMO DATA — SIMULATED. Fares were generated for the demonstration and are not live scrapes from airlines or bus operators."
                if data_type == "Simulated"
                else "The dataset mixes or contains imported rows. Imported figures are labeled separately from the simulated history.",
                None,
                now,
            )
        )
    if overall.get("variation") is not None:
        variation = overall["variation"]
        trend = overall.get("trend") or "Stable"
        rows.append(
            _insight(
                "Market Trend",
                _severity(abs(variation)),
                f"Overall travel index is {trend.lower()}",
                f"The equal-weighted Travel Price Index is {overall['index']:.1f}, which is {variation:+.1f}% versus the baseline period.",
                None,
                now,
            )
        )
    ranked = [row for row in route_stats if row.get("flight_variation") is not None]
    if ranked:
        rising = max(ranked, key=lambda row: row["flight_variation"])
        if rising["flight_variation"] > 1.5:
            rows.append(
                _insight(
                    "Price Alert",
                    _severity(abs(rising["flight_variation"])),
                    f"Flight fares rose on {_route_name(rising)}",
                    f"Flight fares between {rising['source_city']} and {rising['destination_city']} increased by {rising['flight_variation']:.1f}% compared with the baseline period.",
                    rising,
                    now,
                )
            )
        falling = min(ranked, key=lambda row: row["flight_variation"])
        if falling["flight_variation"] < -1.5:
            rows.append(
                _insight(
                    "Cost Saving",
                    _severity(abs(falling["flight_variation"])),
                    f"Flight fares eased on {_route_name(falling)}",
                    f"Flight fares between {falling['source_city']} and {falling['destination_city']} decreased by {abs(falling['flight_variation']):.1f}% compared with the baseline period.",
                    falling,
                    now,
                )
            )
    bus_rows = [row for row in route_stats if row.get("bus_variation") is not None and row["bus_variation"] < -1.5]
    if bus_rows:
        calmest = min(bus_rows, key=lambda row: row["bus_variation"])
        rows.append(
            _insight(
                "Cost Saving",
                "low",
                f"Bus fares fell on {_route_name(calmest)}",
                f"Bus fares between {calmest['source_city']} and {calmest['destination_city']} are {abs(calmest['bus_variation']):.1f}% below the baseline period.",
                calmest,
                now,
            )
        )
    flight_avgs = [row["flight_avg"] for row in route_stats if row.get("flight_avg")]
    bus_avgs = [row["bus_avg"] for row in route_stats if row.get("bus_avg")]
    if flight_avgs and bus_avgs:
        flight_mean = sum(flight_avgs) / len(flight_avgs)
        bus_mean = sum(bus_avgs) / len(bus_avgs)
        if flight_mean:
            gap = (1 - bus_mean / flight_mean) * 100
            rows.append(
                _insight(
                    "Cost Saving",
                    "medium" if gap > 40 else "low",
                    "Buses are cheaper than flights in this sample",
                    f"Bus fares are {gap:.0f}% lower than the average flight fare in the selected dataset.",
                    None,
                    now,
                )
            )
    volatile = [row for row in route_stats if row.get("volatility") is not None]
    if volatile:
        top = max(volatile, key=lambda row: row["volatility"])
        rows.append(
            _insight(
                "Volatility",
                "high" if top["volatility"] >= 8 else "medium",
                f"{_route_name(top)} is the most volatile tracked route",
                f"{top['source_city']}–{top['destination_city']} has the highest price variation among the currently tracked routes, with a coefficient of variation of {top['volatility']:.1f}%.",
                top,
                now,
            )
        )
    below = [
        row
        for row in route_stats
        if row.get("latest_composite") is not None and row.get("mean_composite") not in (None, 0) and row["latest_composite"] < row["mean_composite"]
    ]
    if below:
        sample = min(below, key=lambda row: row["latest_composite"] / row["mean_composite"])
        rows.append(
            _insight(
                "Market Trend",
                "low",
                f"{_route_name(sample)} is below its sample average",
                f"Prices on {_route_name(sample)} are currently below their historical average in the sample dataset.",
                sample,
                now,
            )
        )
    priced = [row for row in route_stats if row.get("cheapest_fare") is not None]
    if priced:
        cheap = min(priced, key=lambda row: row["cheapest_fare"])
        rows.append(
            _insight(
                "Route Analysis",
                "info",
                f"{_route_name(cheap)} is the lowest fare in the sample",
                f"The lowest current fare among tracked routes is the {cheap['cheapest_mode']} average of Rs {cheap['cheapest_fare']:.0f} on {_route_name(cheap)}.",
                cheap,
                now,
            )
        )
    order = {"high": 0, "medium": 1, "low": 2, "info": 3}
    rows.sort(key=lambda row: order.get(row["severity"], 9))
    return rows[:8]


def route_insights(row: dict) -> list[dict]:
    now = datetime.now().isoformat(timespec="seconds")
    name = _route_name(row)
    found: list[dict] = []
    if row.get("flight_variation") is not None:
        direction = "above" if row["flight_variation"] > 0 else "below"
        found.append(
            _insight(
                "Route Analysis",
                _severity(abs(row["flight_variation"])),
                f"Flights on {name}",
                f"Flight fares on this route are {abs(row['flight_variation']):.1f}% {direction} the baseline.",
                row,
                now,
            )
        )
    if row.get("bus_variation") is not None:
        if abs(row["bus_variation"]) <= 1.5:
            sentence = "Bus fares remained comparatively stable during the selected period."
        elif row["bus_variation"] > 0:
            sentence = f"Bus fares on this route are {row['bus_variation']:.1f}% above the baseline."
        else:
            sentence = f"Bus fares on this route are {abs(row['bus_variation']):.1f}% below the baseline."
        found.append(_insight("Market Trend", "low", f"Buses on {name}", sentence, row, now))
    if row.get("flight_avg") and row.get("bus_avg"):
        if row["bus_avg"] < row["flight_avg"]:
            sentence = "The current sample data indicates that buses offer the lowest average fare."
        else:
            sentence = "The current sample data indicates that flights offer the lowest average fare."
        found.append(_insight("Cost Saving", "info", "Cheapest mode on this route", sentence, row, now))
    if row.get("volatility") is not None and row.get("typical_volatility") is not None:
        if row["volatility"] > row["typical_volatility"]:
            sentence = "Price variation is higher than the average across tracked routes."
        else:
            sentence = "Price variation is lower than the average across tracked routes."
        found.append(_insight("Volatility", "medium" if row["volatility"] > row["typical_volatility"] else "low", "Relative volatility", sentence, row, now))
    if row.get("latest_composite") is not None and row.get("mean_composite"):
        if row["latest_composite"] < row["mean_composite"]:
            found.append(
                _insight(
                    "Market Trend",
                    "low",
                    "Below the sample average",
                    "Prices on this route are currently below their historical average in the sample dataset.",
                    row,
                    now,
                )
            )
    return found[:5]

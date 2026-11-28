"""REST API for TravelPulse India."""

from __future__ import annotations

import math
from datetime import datetime

from fastapi import APIRouter, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.analytics.engine import (
    build_dashboard,
    build_index,
    build_route_detail,
    build_trends,
    build_volatility,
    compare_fares,
    route_summaries,
)
from app.collectors.api_collector import collect as collect_api
from app.collectors.csv_importer import parse_csv, parse_json
from app.collectors.flight_collector import collect_flight
from app.collectors.bus_collector import collect_bus
from app.config import DATA_LABELS, RANGE_DAYS
from app.services.exports import PRICE_COLUMNS, price_export, to_csv
from app.services.importer import resolve_records
from app.services.refresh import build_refresh_rows

router = APIRouter()


class RefreshBody(BaseModel):
    note: str | None = None


class JsonImport(BaseModel):
    records: list[dict] = Field(default_factory=list)


def store_of(request: Request):
    return request.app.state.store


def check_range(value: str) -> str:
    if value not in RANGE_DAYS:
        raise HTTPException(status_code=400, detail="range must be 7d, 30d, 90d, 6m, or 1y")
    return value


def check_mode(value: str) -> str:
    if value not in {"all", "flight", "bus"}:
        raise HTTPException(status_code=400, detail="mode must be all, flight, or bus")
    return value


def check_day(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date().isoformat()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD") from exc


def paginate(items: list, page: int, page_size: int) -> dict:
    page = max(1, page)
    page_size = min(100, max(1, page_size))
    start = (page - 1) * page_size
    return {"items": items[start : start + page_size], "page": page, "page_size": page_size, "total": len(items), "pages": max(1, math.ceil(len(items) / page_size))}


def snapshot(request: Request) -> dict:
    store = store_of(request)
    return {
        "routes": store.list_routes(),
        "operators": store.list_operators(),
        "prices": store.list_prices(),
        "sources": store.list_sources(),
        "database": store.kind,
    }


def sort_routes(items: list[dict], sort: str) -> list[dict]:
    def fare(row: dict) -> float:
        values = [value for value in (row.get("flight_avg"), row.get("bus_avg")) if value is not None]
        if not values:
            return 10**12
        return min(values) if sort == "cheapest" else max(values)

    if sort == "expensive":
        return sorted(items, key=lambda row: fare(row), reverse=True)
    if sort == "variation":
        return sorted(items, key=lambda row: abs(row.get("variation") or 0), reverse=True)
    if sort == "popularity":
        return sorted(items, key=lambda row: row.get("popularity") or 0, reverse=True)
    return sorted(items, key=fare)


@router.get("/health", summary="Service and dataset status")
def health(request: Request):
    store = store_of(request)
    counts = store.counts()
    prices = store.list_prices()
    kinds = {row["data_type"] for row in prices} or {"Simulated"}
    data_type = "Simulated" if kinds <= {"Simulated"} else "Mixed" if len(kinds) > 1 else next(iter(kinds))
    return {
        "status": "ok",
        "mode": "demo" if store.kind == "sqlite" else "supabase",
        "database": store.kind,
        "supabase": store.kind == "supabase",
        "demo_mode": data_type != "Real",
        "data_type": data_type,
        "data_label": DATA_LABELS.get(data_type, data_type),
        "routes": counts["routes"],
        "records": counts["records"],
    }


@router.get("/cities")
def cities(request: Request):
    rows = store_of(request).list_routes()
    names = sorted({row["source_city"] for row in rows} | {row["destination_city"] for row in rows})
    return {"cities": names}


@router.get("/operators")
def operators(request: Request, mode: str | None = None):
    rows = store_of(request).list_operators()
    if mode:
        check_mode(mode if mode != "all" else "all")
        if mode != "all":
            rows = [row for row in rows if row["transport_mode"] == mode]
    return {"items": rows}


@router.get("/routes")
def routes(
    request: Request,
    source_city: str | None = None,
    destination_city: str | None = None,
    mode: str = "all",
    q: str | None = None,
    operator: str | None = None,
    min_fare: float | None = None,
    max_fare: float | None = None,
    travel_date: str | None = None,
    sort: str = "cheapest",
    page: int = 1,
    page_size: int = 6,
):
    check_mode(mode)
    travel_date = check_day(travel_date)
    if sort not in {"cheapest", "expensive", "variation", "popularity"}:
        raise HTTPException(status_code=400, detail="Unsupported sort")
    data = snapshot(request)
    items = route_summaries(data["routes"], data["operators"], data["prices"], travel_date, mode)
    needle = (q or "").casefold().strip()
    selected = []
    for row in items:
        if source_city and row["source_city"].casefold() != source_city.casefold():
            continue
        if destination_city and row["destination_city"].casefold() != destination_city.casefold():
            continue
        if needle and needle not in f"{row['source_city']} {row['destination_city']}".casefold():
            continue
        if operator and operator.casefold() not in {name.casefold() for name in row["flight_operators"] + row["bus_operators"]}:
            continue
        fare = row["flight_avg"] if mode == "flight" else row["bus_avg"] if mode == "bus" else row["cheapest_fare"]
        if min_fare is not None and (fare is None or fare < min_fare):
            continue
        if max_fare is not None and (fare is None or fare > max_fare):
            continue
        selected.append(row)
    payload = paginate(sort_routes(selected, sort), page, page_size)
    payload["data_label"] = DATA_LABELS["Simulated"]
    payload["data_type"] = "Simulated"
    return payload


@router.get("/routes/{route_id}")
def route_detail(route_id: str, request: Request):
    data = snapshot(request)
    route = next((row for row in data["routes"] if row["id"] == route_id), None)
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")
    summary = next(row for row in route_summaries(data["routes"], data["operators"], data["prices"], None, "all") if row["id"] == route_id)
    return summary


@router.get("/prices")
@router.get("/prices/history")
def prices(
    request: Request,
    source_city: str | None = None,
    destination_city: str | None = None,
    mode: str | None = None,
    operator: str | None = None,
    travel_date: str | None = None,
    collected_from: str | None = None,
    collected_to: str | None = None,
    min_fare: float | None = None,
    max_fare: float | None = None,
    sort: str = "date_desc",
    page: int = 1,
    page_size: int = 25,
):
    travel_date = check_day(travel_date)
    collected_from = check_day(collected_from)
    collected_to = check_day(collected_to)
    if mode:
        check_mode(mode if mode != "all" else "all")
    data = snapshot(request)
    route_map = {row["id"]: row for row in data["routes"]}
    operator_map = {row["id"]: row for row in data["operators"]}
    rows = []
    for row in data["prices"]:
        route = route_map.get(row["route_id"])
        operator_row = operator_map.get(row["operator_id"])
        if route is None or operator_row is None:
            continue
        if source_city and route["source_city"].casefold() != source_city.casefold():
            continue
        if destination_city and route["destination_city"].casefold() != destination_city.casefold():
            continue
        if mode and mode != "all" and row["transport_mode"] != mode:
            continue
        if operator and operator_row["name"].casefold() != operator.casefold() and operator_row["id"] != operator:
            continue
        if travel_date and row["travel_date"] != travel_date:
            continue
        collected_day = row["collected_at"][:10]
        if collected_from and collected_day < collected_from:
            continue
        if collected_to and collected_day > collected_to:
            continue
        if min_fare is not None and row["fare"] < min_fare:
            continue
        if max_fare is not None and row["fare"] > max_fare:
            continue
        rows.append({**row, "route": f"{route['source_city']} → {route['destination_city']}", "operator": operator_row["name"], "source_city": route["source_city"], "destination_city": route["destination_city"]})
    if sort == "fare_asc":
        rows.sort(key=lambda item: item["fare"])
    elif sort == "fare_desc":
        rows.sort(key=lambda item: item["fare"], reverse=True)
    else:
        rows.sort(key=lambda item: (item["travel_date"], item["collected_at"]), reverse=True)
    payload = paginate(rows, page, page_size)
    payload["data_label"] = DATA_LABELS["Simulated"]
    return payload


@router.get("/prices/current")
def current_prices(request: Request, page: int = 1, page_size: int = 25, mode: str = "all"):
    check_mode(mode)
    data = snapshot(request)
    route_map = {row["id"]: row for row in data["routes"]}
    operator_map = {row["id"]: row for row in data["operators"]}
    best: dict[tuple, dict] = {}
    for row in data["prices"]:
        if mode != "all" and row["transport_mode"] != mode:
            continue
        key = (row["route_id"], row["operator_id"])
        current = best.get(key)
        if current is None or (row["travel_date"], row["collected_at"]) > (current["travel_date"], current["collected_at"]):
            best[key] = row
    items = []
    for row in best.values():
        route = route_map.get(row["route_id"])
        operator_row = operator_map.get(row["operator_id"])
        if route and operator_row:
            items.append({**row, "route": f"{route['source_city']} → {route['destination_city']}", "operator": operator_row["name"]})
    items.sort(key=lambda item: item["fare"])
    return paginate(items, page, page_size)


@router.get("/compare")
def compare(
    request: Request,
    source_city: str = Query(..., alias="from"),
    destination_city: str = Query(..., alias="to"),
    travel_date: str | None = None,
    mode: str = "all",
    passengers: int = 1,
):
    check_mode(mode)
    travel_date = check_day(travel_date)
    if passengers < 1 or passengers > 9:
        raise HTTPException(status_code=400, detail="passengers must be between 1 and 9")
    data = snapshot(request)
    return compare_fares(data["routes"], data["operators"], data["prices"], source_city, destination_city, travel_date, mode, passengers)


@router.get("/analytics/dashboard")
def dashboard(request: Request, range_key: str = Query("30d", alias="range"), mode: str = "all"):
    check_range(range_key)
    check_mode(mode)
    data = snapshot(request)
    result = build_dashboard(data["routes"], data["operators"], data["prices"], data["sources"], range_key, mode, data["database"])
    store_of(request).replace_insights(result["insights"])
    return result


@router.get("/analytics/index")
def index(request: Request, range_key: str = Query("30d", alias="range")):
    check_range(range_key)
    data = snapshot(request)
    result = build_index(data["routes"], data["operators"], data["prices"], range_key)
    store_of(request).replace_indices(result.pop("stored_rows"))
    return result


@router.get("/analytics/trends")
def trends(
    request: Request,
    route_id: str | None = None,
    mode: str = "all",
    operator_id: str | None = None,
    range_key: str = Query("30d", alias="range"),
):
    check_range(range_key)
    check_mode(mode)
    data = snapshot(request)
    return build_trends(data["routes"], data["operators"], data["prices"], route_id, mode, operator_id, range_key)


@router.get("/analytics/route/{route_id}")
def route_analytics(route_id: str, request: Request, range_key: str = Query("30d", alias="range"), mode: str = "all"):
    check_range(range_key)
    check_mode(mode)
    data = snapshot(request)
    result = build_route_detail(data["routes"], data["operators"], data["prices"], route_id, range_key, mode)
    if result is None:
        raise HTTPException(status_code=404, detail="Route not found")
    return result


@router.get("/analytics/volatility")
def volatility(request: Request, range_key: str = Query("30d", alias="range"), mode: str = "all"):
    check_range(range_key)
    check_mode(mode)
    data = snapshot(request)
    return build_volatility(data["routes"], data["operators"], data["prices"], range_key, mode)


@router.get("/insights")
def insights(request: Request, category: str | None = None, severity: str | None = None, route_id: str | None = None):
    data = snapshot(request)
    rows = build_dashboard(data["routes"], data["operators"], data["prices"], data["sources"], "30d", "all", data["database"])["insights"]
    store_of(request).replace_insights(rows)
    if category:
        rows = [row for row in rows if row["category"] == category]
    if severity:
        rows = [row for row in rows if row["severity"] == severity]
    if route_id:
        rows = [row for row in rows if row["route_id"] in {route_id, None}]
    return {"items": rows, "data_label": DATA_LABELS["Simulated"]}


@router.get("/data-sources")
def data_sources(request: Request):
    store = store_of(request)
    flight = collect_flight()
    bus = collect_bus()
    api = collect_api()
    mapping = {"flight-collector": flight, "bus-collector": bus, "permitted-api": api}
    for source_id, result in mapping.items():
        store.update_source(source_id, status=result["status"], last_error=result["error"], records_collected=len(result["records"]))
    return {"items": store.list_sources(), "demo_mode": store.kind != "supabase", "database": store.kind}


@router.post("/refresh")
def refresh(request: Request, body: RefreshBody | None = None):
    del body
    store = store_of(request)
    rows = build_refresh_rows(store.list_routes(), store.list_prices())
    if not rows:
        raise HTTPException(status_code=400, detail="There are no demo fares to refresh")
    added = store.insert_prices(rows)
    store.update_source("demo-generator", status="active", last_successful_collection=datetime.now().isoformat(timespec="seconds"), records_collected=store.counts()["records"], last_error=None)
    return {
        "status": "ok",
        "data_type": "Simulated",
        "data_label": DATA_LABELS["Simulated"],
        "message": "Simulated prices refreshed. These are not live fares.",
        "records_added": added,
        "travel_date": rows[0]["travel_date"],
    }


def _import(request: Request, parsed: dict) -> dict:
    store = store_of(request)
    resolved = resolve_records(store.list_routes(), store.list_operators(), parsed["records"])
    added = store.insert_prices(resolved["rows"])
    if added:
        store.update_source("csv-import", status="active", last_successful_collection=datetime.now().isoformat(timespec="seconds"), records_collected=added, last_error=None)
    return {"added": added, "errors": parsed["errors"] + resolved["errors"], "data_type": "Imported", "data_label": DATA_LABELS["Imported"]}


@router.post("/import/csv")
async def import_csv(request: Request, file: UploadFile = File(...)):
    text = (await file.read()).decode("utf-8-sig")
    try:
        parsed = parse_csv(text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _import(request, parsed)


@router.post("/import/json")
def import_json(payload: JsonImport, request: Request):
    try:
        parsed = parse_json(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _import(request, parsed)


@router.get("/export/csv")
def export_csv(request: Request, dataset: str = "current", route_id: str | None = None, mode: str = "all"):
    check_mode(mode)
    if dataset not in {"current", "history", "index", "operators", "routes"}:
        raise HTTPException(status_code=400, detail="dataset must be current, history, index, operators, or routes")
    data = snapshot(request)
    prices = data["prices"]
    if route_id:
        prices = [row for row in prices if row["route_id"] == route_id]
    if mode != "all":
        prices = [row for row in prices if row["transport_mode"] == mode]
    if dataset in {"current", "operators"}:
        body = price_export(data["routes"], data["operators"], prices, latest_only=True)
    elif dataset == "history":
        body = price_export(data["routes"], data["operators"], prices, latest_only=False)
    elif dataset == "routes":
        rows = route_summaries(data["routes"], data["operators"], data["prices"], None, mode)
        body = to_csv(
            [
                {
                    "route": row["label"].replace(" → ", " -> "),
                    "transport_mode": row["cheapest_mode"] or "",
                    "operator": "",
                    "price": row["cheapest_fare"],
                    "travel_date": "",
                    "collection_date": row["last_updated"] or "",
                    "source": "TravelPulse Demo Generator",
                    "data_type": row["data_type"],
                    "flight_index": row["flight_index"],
                    "bus_index": row["bus_index"],
                    "variation_percentage": row["variation"],
                }
                for row in rows
            ],
            PRICE_COLUMNS + ["flight_index", "bus_index", "variation_percentage"],
        )
    else:
        result = build_index(data["routes"], data["operators"], data["prices"], "30d")
        body = to_csv(
            [
                {
                    "route": row["label"].replace(" → ", " -> "),
                    "transport_mode": mode_name,
                    "operator": "",
                    "price": block["current_average_price"],
                    "travel_date": result["as_of"] or "",
                    "collection_date": "",
                    "source": "TravelPulse index engine",
                    "data_type": result["data_type"],
                    "index_value": block["index_value"],
                    "variation_percentage": block["variation_percentage"],
                    "baseline_price": block["baseline_price"],
                }
                for row in result["routes"]
                for mode_name, block in (("flight", row["flight"]), ("bus", row["bus"]), ("overall", row["overall"]))
            ],
            PRICE_COLUMNS + ["index_value", "variation_percentage", "baseline_price"],
        )
    return Response(content=body, media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="travelpulse-{dataset}.csv"'})

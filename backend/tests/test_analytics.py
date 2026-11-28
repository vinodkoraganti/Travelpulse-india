from app.analytics.engine import build_dashboard
from app.services.refresh import next_fare
import random


def _route():
    return {
        "id": "vtz-hyd",
        "source_city": "Visakhapatnam",
        "source_state": "Andhra Pradesh",
        "destination_city": "Hyderabad",
        "destination_state": "Telangana",
        "distance_km": 618,
        "popularity": 80,
    }


def _price(day: int, fare: float):
    travel = f"2026-01-{day:02d}"
    return {
        "route_id": "vtz-hyd",
        "operator_id": "indigo",
        "transport_mode": "flight",
        "travel_date": travel,
        "departure_time": "06:20",
        "fare": fare,
        "collected_at": f"{travel}T08:00:00",
        "created_at": f"{travel}T08:00:00",
        "data_type": "Simulated",
        "source_name": "fixture",
        "currency": "INR",
    }


def test_engine_index_matches_formula():
    operators = [{"id": "indigo", "name": "IndiGo", "transport_mode": "flight", "operator_type": "LCC", "active": True}]
    prices = [_price(day, 4000) for day in range(1, 15)] + [_price(15, 5000)]
    dashboard = build_dashboard([_route()], operators, prices, [], "30d", "all", "sqlite")
    assert dashboard["kpis"]["flight_index"]["value"] == 125
    assert dashboard["kpis"]["flight_index"]["trend"] == "Rising"
    assert dashboard["data_label"] == "DEMO DATA — SIMULATED"


def test_empty_dataset():
    dashboard = build_dashboard([], [], [], [], "30d", "all", "sqlite")
    assert dashboard["kpis"]["overall_index"]["value"] is None
    assert dashboard["kpis"]["records"]["value"] == 0


def test_refresh_fares_stay_positive():
    rng = random.Random(7)
    for _ in range(40):
        fare = next_fare(4000, 4000, rng)
        assert fare > 0
        assert 2000 <= fare <= 8000

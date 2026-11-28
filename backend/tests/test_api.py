import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("TRAVELPULSE_DB", str(tmp_path / "travelpulse.db"))
    monkeypatch.setenv("TRAVELPULSE_DEMO_DAYS", "30")
    monkeypatch.setenv("TRAVELPULSE_DISABLE_SUPABASE", "1")
    from app.main import create_app

    return TestClient(create_app())


def test_health_is_demo(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["demo_mode"] is True
    assert body["data_label"] == "DEMO DATA — SIMULATED"
    assert body["routes"] >= 10


def test_route_filter(client):
    response = client.get("/api/routes", params={"source_city": "Delhi", "page_size": 20})
    assert response.status_code == 200
    items = response.json()["items"]
    assert items
    assert all(item["source_city"] == "Delhi" for item in items)


def test_compare_and_refresh(client):
    compared = client.get("/api/compare", params={"from": "Visakhapatnam", "to": "Hyderabad", "passengers": 1})
    assert compared.status_code == 200
    body = compared.json()
    assert body["flights"]
    assert body["buses"]
    assert body["summary"]["best_value_mode"] == "bus"
    assert body["data_type"] == "Simulated"
    before = body["matched_date"]
    refreshed = client.post("/api/refresh")
    assert refreshed.status_code == 200
    payload = refreshed.json()
    assert payload["data_type"] == "Simulated"
    assert payload["records_added"] > 0
    assert payload["travel_date"] > before
    again = client.get("/api/compare", params={"from": "Visakhapatnam", "to": "Hyderabad"})
    assert again.json()["matched_date"] == payload["travel_date"]


def test_missing_route_does_not_invent_prices(client):
    response = client.get("/api/compare", params={"from": "Pune", "to": "Delhi"})
    assert response.status_code == 200
    assert response.json()["flights"] == []
    assert response.json()["message"]


def test_csv_export_and_import(client):
    exported = client.get("/api/export/csv", params={"dataset": "current"})
    assert exported.status_code == 200
    assert "data_type" in exported.text.splitlines()[0]
    assert "Simulated" in exported.text
    csv_text = "source_city,destination_city,transport_mode,operator,travel_date,fare,source_name\nVisakhapatnam,Hyderabad,flight,IndiGo,2026-04-01,5100,Campus Survey\n"
    imported = client.post("/api/import/csv", files={"file": ("fares.csv", csv_text, "text/csv")})
    assert imported.status_code == 200
    assert imported.json()["added"] == 1
    assert imported.json()["data_type"] == "Imported"

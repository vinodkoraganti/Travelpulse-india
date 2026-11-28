from app.collectors.csv_importer import parse_csv
from app.collectors.flight_collector import collect_flight
from app.collectors.api_collector import collect


def test_flight_collector_is_not_configured(monkeypatch):
    monkeypatch.delenv("TRAVELPULSE_FLIGHT_PAGE_URL", raising=False)
    result = collect_flight()
    assert result["status"] == "not_configured"
    assert result["records"] == []


def test_flight_collector_blocks_unlisted_host(monkeypatch):
    monkeypatch.setenv("TRAVELPULSE_FLIGHT_PAGE_URL", "https://example.com/fares")
    monkeypatch.setenv("TRAVELPULSE_ALLOWLIST", "")
    result = collect_flight()
    assert result["status"] == "blocked"
    assert result["records"] == []


def test_api_collector_without_url(monkeypatch):
    monkeypatch.delenv("TRAVELPULSE_FARE_API_URL", raising=False)
    result = collect()
    assert result["status"] == "not_configured"


def test_csv_rejects_invalid_fare():
    parsed = parse_csv("source_city,destination_city,transport_mode,operator,travel_date,fare\nDelhi,Mumbai,flight,IndiGo,2026-05-01,-20\n")
    assert parsed["records"] == []
    assert parsed["errors"]

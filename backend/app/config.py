"""Runtime configuration. Secrets come from the environment, never from source code."""

from __future__ import annotations

import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = PROJECT_ROOT / "data" / "demo_routes.json"
DEMO_PRICES_SAMPLE = PROJECT_ROOT / "data" / "demo_prices.json"

RANGE_DAYS = {"7d": 7, "30d": 30, "90d": 90, "6m": 182, "1y": 365}
DATA_LABELS = {
    "Simulated": "DEMO DATA — SIMULATED",
    "Imported": "IMPORTED DATA",
    "Real": "LIVE DATA",
    "Mixed": "MIXED DATA",
}


def demo_days() -> int:
    raw = os.environ.get("TRAVELPULSE_DEMO_DAYS", "120")
    try:
        value = int(raw)
    except ValueError:
        return 120
    return max(16, min(value, 400))


def db_path() -> str:
    configured = os.environ.get("TRAVELPULSE_DB")
    if configured:
        return configured
    path = BACKEND_ROOT / "data" / "travelpulse.db"
    path.parent.mkdir(parents=True, exist_ok=True)
    return str(path)


def supabase_settings() -> tuple[str, str] | None:
    if os.environ.get("TRAVELPULSE_DISABLE_SUPABASE") == "1":
        return None
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        return None
    return url.rstrip("/"), key


def cors_origins() -> list[str]:
    raw = os.environ.get("CORS_ORIGINS", "*").strip()
    if raw == "*":
        return ["*"]
    return [part.strip() for part in raw.split(",") if part.strip()]

"""Optional JSON fare API. Unused unless TRAVELPULSE_FARE_API_URL is set."""

from __future__ import annotations

import logging
import os

import requests

from app.collectors.http_utils import with_retries
from app.collectors.normalize import row_from_mapping

logger = logging.getLogger("travelpulse.collectors")


def collect() -> dict:
    url = os.getenv("TRAVELPULSE_FARE_API_URL", "").strip()
    if not url:
        return {
            "status": "not_configured",
            "error": "TRAVELPULSE_FARE_API_URL is not set.",
            "records": [],
        }

    def download() -> requests.Response:
        response = requests.get(url, timeout=8, headers={"Accept": "application/json", "User-Agent": "TravelPulseIndia/1.0"})
        response.raise_for_status()
        return response

    try:
        payload = with_retries(download).json()
    except (requests.RequestException, ValueError) as exc:
        logger.warning("fare API failed: %s", exc)
        return {"status": "error", "error": str(exc), "records": []}
    rows = payload.get("records", payload) if isinstance(payload, dict) else payload
    if not isinstance(rows, list):
        return {"status": "error", "error": "Fare API did not return a list of records.", "records": []}
    records = []
    errors = []
    for index, item in enumerate(rows, start=1):
        if not isinstance(item, dict):
            errors.append(f"row {index}: expected an object")
            continue
        try:
            records.append(row_from_mapping(item, "Real", "permitted-api"))
        except (ValueError, TypeError) as exc:
            errors.append(f"row {index}: {exc}")
    return {"status": "ok" if records else "empty", "error": "; ".join(errors) or None, "records": records}

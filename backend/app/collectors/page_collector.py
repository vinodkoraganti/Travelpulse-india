"""Fetch a fare table only from a host the operator explicitly allowlisted."""

from __future__ import annotations

import logging
import os
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup

from app.collectors.http_utils import with_retries
from app.collectors.normalize import row_from_mapping

logger = logging.getLogger("travelpulse.collectors")


def collect_allowlisted(url: str | None, allowlist: str | None, source_name: str) -> dict:
    if not url:
        return {"status": "not_configured", "error": f"No URL configured for {source_name}.", "records": []}
    host = (urlparse(url).hostname or "").lower()
    allowed = {item.strip().lower() for item in (allowlist or "").split(",") if item.strip()}
    if host not in allowed:
        logger.info("refusing %s because %s is not allowlisted", source_name, host or url)
        return {
            "status": "blocked",
            "error": "Refusing to collect from a host that is not on TRAVELPULSE_ALLOWLIST.",
            "records": [],
        }

    def download() -> requests.Response:
        response = requests.get(url, timeout=8, headers={"User-Agent": "TravelPulseIndia/1.0 (demo)"})
        response.raise_for_status()
        return response

    try:
        response = with_retries(download)
    except requests.RequestException as exc:
        return {"status": "error", "error": str(exc), "records": []}
    if len(response.content) > 1_000_000:
        return {"status": "error", "error": "Response exceeded the 1 MB collector limit.", "records": []}
    table = BeautifulSoup(response.text, "html.parser").find("table")
    if table is None:
        return {"status": "empty", "error": "Allowlisted page has no HTML table.", "records": []}
    headers = [cell.get_text(strip=True) for cell in table.find_all("th")]
    records = []
    errors = []
    for index, tr in enumerate(table.find_all("tr")[1:], start=1):
        cells = [cell.get_text(strip=True) for cell in tr.find_all("td")]
        if len(cells) != len(headers) or not headers:
            continue
        try:
            records.append(row_from_mapping(dict(zip(headers, cells, strict=True)), "Real", source_name))
        except (ValueError, TypeError) as exc:
            errors.append(f"row {index}: {exc}")
    return {"status": "ok" if records else "empty", "error": "; ".join(errors) or None, "records": records}


def collect_flight() -> dict:
    return collect_allowlisted(
        os.getenv("TRAVELPULSE_FLIGHT_PAGE_URL", "").strip() or None,
        os.getenv("TRAVELPULSE_ALLOWLIST"),
        "flight-collector",
    )


def collect_bus() -> dict:
    return collect_allowlisted(
        os.getenv("TRAVELPULSE_BUS_PAGE_URL", "").strip() or None,
        os.getenv("TRAVELPULSE_ALLOWLIST"),
        "bus-collector",
    )

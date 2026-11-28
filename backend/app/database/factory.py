"""Optional Supabase REST store. Any failure falls back to SQLite."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from app.collectors.demo_data_generator import build_dataset
from app.database.sqlite_store import SqliteStore

logger = logging.getLogger("travelpulse.supabase")


class SupabaseStore(SqliteStore):
    """Uses PostgREST when the schema from database/schema.sql is present.

    Local SQLite remains the working copy if the network or schema is unavailable.
    This subclass is selected only after a successful routes probe.
    """

    kind = "supabase"

    def __init__(self, url: str, key: str, mirror_path: str):
        super().__init__(mirror_path)
        self.url = url.rstrip("/")
        self.client = httpx.Client(
            base_url=f"{self.url}/rest/v1",
            timeout=20,
            headers={"apikey": key, "Authorization": f"Bearer {key}"},
        )

    def probe(self) -> None:
        response = self.client.get("/routes", params={"select": "id", "limit": 1})
        response.raise_for_status()

    def ensure_ready(self) -> None:
        self.probe()
        dataset = build_dataset()
        existing = self.client.get("/routes", params={"select": "id", "limit": 1})
        existing.raise_for_status()
        if existing.json():
            logger.info("Supabase routes table already has data; local demo mirror will still serve the API")
        else:
            self._insert_table("routes", dataset["routes"])
            self._insert_table("operators", [{**row, "active": True} for row in dataset["operators"]])
            self._insert_table("data_sources", dataset["sources"])
            for offset in range(0, len(dataset["prices"]), 400):
                self._insert_table("price_records", dataset["prices"][offset : offset + 400])
        super().ensure_ready()

    def _insert_table(self, table: str, rows: list[dict]) -> None:
        if not rows:
            return
        response = self.client.post(f"/{table}", json=rows, headers={"Prefer": "resolution=ignore-duplicates"})
        if response.status_code >= 300:
            raise RuntimeError(f"Supabase insert into {table} failed: {response.text[:300]}")


def open_store(sqlite_path: str, supabase: tuple[str, str] | None):
    if supabase:
        url, key = supabase
        try:
            store = SupabaseStore(url, key, sqlite_path)
            store.ensure_ready()
            logger.info("Supabase probe succeeded")
            return store
        except Exception as exc:
            logger.warning("Supabase unavailable (%s). Starting in demo mode.", exc)
    store = SqliteStore(sqlite_path)
    store.ensure_ready()
    return store

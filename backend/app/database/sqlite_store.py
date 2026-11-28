"""Local SQLite database used whenever Supabase is not configured."""

from __future__ import annotations

import sqlite3
from datetime import datetime
from typing import Any

from app.collectors.demo_data_generator import GENERATOR_VERSION, build_dataset
from app.config import demo_days

SCHEMA = """
CREATE TABLE IF NOT EXISTS routes (
  id TEXT PRIMARY KEY,
  source_city TEXT NOT NULL,
  source_state TEXT NOT NULL,
  destination_city TEXT NOT NULL,
  destination_state TEXT NOT NULL,
  distance_km INTEGER NOT NULL CHECK (distance_km >= 0),
  popularity INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS operators (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  transport_mode TEXT NOT NULL CHECK (transport_mode IN ('flight', 'bus')),
  operator_type TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS price_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route_id TEXT NOT NULL REFERENCES routes(id),
  operator_id TEXT NOT NULL REFERENCES operators(id),
  transport_mode TEXT NOT NULL CHECK (transport_mode IN ('flight', 'bus')),
  travel_date TEXT NOT NULL,
  departure_time TEXT,
  arrival_time TEXT,
  arrival_offset INTEGER NOT NULL DEFAULT 0,
  duration_minutes INTEGER,
  fare REAL NOT NULL CHECK (fare >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  source_name TEXT NOT NULL,
  source_url TEXT,
  data_type TEXT NOT NULL CHECK (data_type IN ('Real', 'Simulated', 'Imported')),
  stops INTEGER,
  service_class TEXT,
  is_ac INTEGER,
  layout TEXT,
  collected_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS route_indices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route_id TEXT NOT NULL REFERENCES routes(id),
  transport_mode TEXT NOT NULL,
  baseline_price REAL,
  current_average_price REAL,
  index_value REAL,
  variation_percentage REAL,
  calculated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS data_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  status TEXT NOT NULL,
  last_successful_collection TEXT,
  last_error TEXT,
  records_collected INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS insights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route_id TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL,
  generated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prices_route_date ON price_records (route_id, travel_date);
CREATE INDEX IF NOT EXISTS idx_prices_mode ON price_records (transport_mode);
CREATE INDEX IF NOT EXISTS idx_prices_operator ON price_records (operator_id);
CREATE INDEX IF NOT EXISTS idx_prices_collected ON price_records (collected_at);
"""


class SqliteStore:
    kind = "sqlite"

    def __init__(self, path: str):
        self.path = path
        self._prices: list[dict] | None = None

    def connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path, timeout=30)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def ensure_ready(self) -> None:
        with self.connect() as conn:
            conn.executescript(SCHEMA)
        self._seed_if_needed()

    def _meta(self, key: str) -> str | None:
        with self.connect() as conn:
            row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
        return None if row is None else row["value"]

    def _set_meta(self, key: str, value: str) -> None:
        with self.connect() as conn:
            conn.execute("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, value))

    def _seed_if_needed(self) -> None:
        with self.connect() as conn:
            types = {row["data_type"] for row in conn.execute("SELECT DISTINCT data_type FROM price_records")}
            count = conn.execute("SELECT COUNT(*) AS n FROM price_records").fetchone()["n"]
            signature = conn.execute("SELECT value FROM meta WHERE key = 'signature'").fetchone()
            current = None if signature is None else signature["value"]
        expected = f"{GENERATOR_VERSION}:{demo_days()}"
        if count and current == expected:
            return
        dataset = build_dataset()
        with self.connect() as conn:
            reseed = count == 0 or (current != dataset["signature"] and types <= {"Simulated"})
            if reseed:
                conn.execute("DELETE FROM insights")
                conn.execute("DELETE FROM route_indices")
                conn.execute("DELETE FROM price_records")
            for route in dataset["routes"]:
                conn.execute(
                    """INSERT INTO routes (id, source_city, source_state, destination_city, destination_state, distance_km, popularity, active, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                       ON CONFLICT(id) DO UPDATE SET popularity = excluded.popularity, distance_km = excluded.distance_km""",
                    (route["id"], route["source_city"], route["source_state"], route["destination_city"], route["destination_state"], route["distance_km"], route["popularity"], 1, route["created_at"]),
                )
            for operator in dataset["operators"]:
                conn.execute(
                    """INSERT INTO operators (id, name, transport_mode, operator_type, active)
                       VALUES (?, ?, ?, ?, 1)
                       ON CONFLICT(id) DO UPDATE SET name = excluded.name""",
                    (operator["id"], operator["name"], operator["transport_mode"], operator["operator_type"]),
                )
            for source in dataset["sources"]:
                conn.execute(
                    """INSERT INTO data_sources (id, name, source_type, status, last_successful_collection, last_error, records_collected)
                       VALUES (?, ?, ?, ?, ?, ?, ?)
                       ON CONFLICT(id) DO NOTHING""",
                    (source["id"], source["name"], source["source_type"], source["status"], source["last_successful_collection"], source["last_error"], source["records_collected"]),
                )
            if reseed:
                self._insert_many(conn, dataset["prices"])
                conn.execute(
                    "UPDATE data_sources SET records_collected = ?, last_successful_collection = ?, status = 'active', last_error = NULL WHERE id = 'demo-generator'",
                    (len(dataset["prices"]), datetime.now().isoformat(timespec="seconds")),
                )
                conn.execute("INSERT INTO meta (key, value) VALUES ('signature', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (dataset["signature"],))
        self._prices = None

    def _insert_many(self, conn: sqlite3.Connection, rows: list[dict]) -> int:
        if not rows:
            return 0
        existing = {
            (row["route_id"], row["operator_id"], row["travel_date"], row["departure_time"], round(float(row["fare"]), 2), row["data_type"])
            for row in conn.execute("SELECT route_id, operator_id, travel_date, departure_time, fare, data_type FROM price_records")
        }
        payload = []
        for row in rows:
            key = (row["route_id"], row["operator_id"], row["travel_date"], row.get("departure_time"), round(float(row["fare"]), 2), row["data_type"])
            if key in existing:
                continue
            existing.add(key)
            payload.append(
                (
                    row["route_id"], row["operator_id"], row["transport_mode"], row["travel_date"], row.get("departure_time"),
                    row.get("arrival_time"), row.get("arrival_offset") or 0, row.get("duration_minutes"), row["fare"], row.get("currency") or "INR",
                    row["source_name"], row.get("source_url"), row["data_type"], row.get("stops"), row.get("service_class"),
                    None if row.get("is_ac") is None else int(bool(row["is_ac"])), row.get("layout"), row["collected_at"], row.get("created_at") or row["collected_at"],
                )
            )
        conn.executemany(
            """INSERT INTO price_records (
                   route_id, operator_id, transport_mode, travel_date, departure_time, arrival_time, arrival_offset,
                   duration_minutes, fare, currency, source_name, source_url, data_type, stops, service_class, is_ac, layout, collected_at, created_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            payload,
        )
        return len(payload)

    def insert_prices(self, rows: list[dict]) -> int:
        with self.connect() as conn:
            added = self._insert_many(conn, rows)
        self._prices = None
        return added

    def list_routes(self) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM routes WHERE active = 1 ORDER BY popularity DESC, source_city").fetchall()
        return [{**dict(row), "active": bool(row["active"])} for row in rows]

    def list_operators(self) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM operators WHERE active = 1 ORDER BY transport_mode, name").fetchall()
        return [{**dict(row), "active": bool(row["active"])} for row in rows]

    def list_prices(self) -> list[dict]:
        if self._prices is None:
            with self.connect() as conn:
                rows = conn.execute("SELECT * FROM price_records").fetchall()
            self._prices = [{**dict(row), "is_ac": None if row["is_ac"] is None else bool(row["is_ac"])} for row in rows]
        return self._prices

    def list_sources(self) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM data_sources ORDER BY name").fetchall()
        return [dict(row) for row in rows]

    def update_source(self, source_id: str, **fields: Any) -> None:
        if not fields:
            return
        assignments = ", ".join(f"{key} = ?" for key in fields)
        with self.connect() as conn:
            conn.execute(f"UPDATE data_sources SET {assignments} WHERE id = ?", (*fields.values(), source_id))

    def replace_insights(self, rows: list[dict]) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM insights")
            conn.executemany(
                "INSERT INTO insights (route_id, category, title, description, severity, generated_at) VALUES (?, ?, ?, ?, ?, ?)",
                [(row.get("route_id"), row["category"], row["title"], row["description"], row["severity"], row["generated_at"]) for row in rows],
            )

    def list_insights(self) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM insights ORDER BY generated_at DESC").fetchall()
        return [dict(row) for row in rows]

    def replace_indices(self, rows: list[dict]) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM route_indices")
            conn.executemany(
                """INSERT INTO route_indices (route_id, transport_mode, baseline_price, current_average_price, index_value, variation_percentage, calculated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                [(row["route_id"], row["transport_mode"], row["baseline_price"], row["current_average_price"], row["index_value"], row["variation_percentage"], row["calculated_at"]) for row in rows],
            )

    def counts(self) -> dict:
        with self.connect() as conn:
            routes = conn.execute("SELECT COUNT(*) AS n FROM routes").fetchone()["n"]
            records = conn.execute("SELECT COUNT(*) AS n FROM price_records").fetchone()["n"]
        return {"routes": routes, "records": records}

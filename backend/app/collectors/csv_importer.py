"""CSV and JSON import into the shared fare record shape."""

from __future__ import annotations

import csv
import io
import json
from typing import Any

from app.collectors.normalize import row_from_mapping


def parse_csv(text: str) -> dict[str, Any]:
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValueError("CSV needs a header row")
    records = []
    errors = []
    for index, raw in enumerate(reader, start=2):
        try:
            records.append(row_from_mapping(raw, "Imported", "CSV import"))
        except (ValueError, TypeError) as exc:
            errors.append({"row": index, "message": str(exc)})
    return {"records": records, "errors": errors}


def parse_json(payload: Any) -> dict[str, Any]:
    rows = payload.get("records", payload) if isinstance(payload, dict) else payload
    if not isinstance(rows, list):
        raise ValueError("JSON import expects a list or an object with records")
    records = []
    errors = []
    for index, raw in enumerate(rows, start=1):
        if not isinstance(raw, dict):
            errors.append({"row": index, "message": "expected an object"})
            continue
        try:
            records.append(row_from_mapping(raw, "Imported", str(raw.get("source_name") or "JSON import")))
        except (ValueError, TypeError) as exc:
            errors.append({"row": index, "message": str(exc)})
    return {"records": records, "errors": errors}

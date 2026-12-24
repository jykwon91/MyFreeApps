"""A source's entry in the lineup pack, both ways (lineup_exporter / lineup_importer).

``deleted_at`` is written only for a deleted source, so a pack of live sources
keeps the shape it always had.
"""
from __future__ import annotations

from datetime import datetime

from app.models.game.source import Source


def source_entry(source: Source) -> dict:
    entry: dict = {
        "id": str(source.id),
        "kind": source.kind,
        "config_json": source.config_json or {},
    }
    if source.deleted_at is not None:
        entry["deleted_at"] = source.deleted_at.isoformat()
    return entry


def source_deleted_at(entry: dict) -> datetime | None:
    value = entry.get("deleted_at")
    return datetime.fromisoformat(value) if value else None

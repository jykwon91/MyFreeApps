"""A source's entry in the lineup pack, both ways (lineup_exporter / lineup_importer).

``deleted_at`` is written only for a deleted source, so a pack of live sources
keeps the shape it always had.
"""
from __future__ import annotations

from datetime import datetime

from app.models.game.source import Source
from app.schemas.game.source_pack_entry import SourcePackEntry
from app.services.game.pack_error import PackError


def source_entry(source: Source) -> SourcePackEntry:
    entry: SourcePackEntry = {
        "id": str(source.id),
        "kind": source.kind,
        "config_json": source.config_json or {},
    }
    if source.deleted_at is not None:
        entry["deleted_at"] = source.deleted_at.isoformat()
    return entry


def source_deleted_at(entry: SourcePackEntry) -> datetime | None:
    """The entry's deletion time, or None for a live source.

    Refuses a pack from before ``deleted_at`` existed (its deletion sits in
    ``config_json['deleted']``, which would import as live and write the dead
    key back) and a timestamp with no UTC offset.
    """
    if "deleted" in (entry.get("config_json") or {}):
        raise PackError(
            f"source {entry['id']} carries config_json['deleted']: the pack predates "
            "deleted_at; re-export it"
        )
    value = entry.get("deleted_at")
    if not value:
        return None
    try:
        deleted_at = datetime.fromisoformat(value)
    except ValueError as exc:
        raise PackError(f"source {entry['id']} deleted_at {value!r} is not ISO 8601") from exc
    if deleted_at.tzinfo is None:
        raise PackError(f"source {entry['id']} deleted_at {value!r} has no UTC offset")
    return deleted_at

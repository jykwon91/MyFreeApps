"""A source's entry in the lineup pack (source_pack_mapper)."""
from __future__ import annotations

from typing import NotRequired, TypedDict


class SourcePackEntry(TypedDict):
    id: str
    kind: str
    config_json: dict
    # ISO 8601 with a UTC offset; present only for a deleted source.
    deleted_at: NotRequired[str]

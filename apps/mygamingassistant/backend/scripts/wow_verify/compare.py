"""Comparing claims with the API, and deciding what a difference means.

The API's static data can be older than the client the site's data is built
from. So what an answer means depends on the two builds:

* **API as new as the client, or newer:** a missing item or a different value
  means the site is wrong. It fails and can't be accepted.
* **API older than the client:** either may be right. A difference still fails
  until someone has looked at it and recorded it with ``--accept``. A recorded
  item is shown as unconfirmed, never as checked, and the record holds both
  values, so a change on either side fails again.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any

from scripts.wow_verify.claim_source import Claims
from scripts.wow_verify.comparison import Comparison


def build_number(build: str) -> tuple[int, ...]:
    """``1.60.1.70399`` as numbers, so builds order."""
    return tuple(int(part) for part in build.split("."))


def api_is_older(api_build: str, client_build: str) -> bool:
    return build_number(api_build) < build_number(client_build)


def claims_hash(claims: Claims) -> str:
    """A fingerprint of what the site shows, whatever the file's layout or line endings."""
    canonical = json.dumps(
        {str(k): claims[k] for k in sorted(claims)}, sort_keys=True, ensure_ascii=False, separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def compare(claims: Claims, api: dict[int, dict[str, Any] | None]) -> Comparison:
    """``api`` is each item's ``api_facts``, or None where the API has no such item."""
    missing: list[int] = []
    differs: dict[int, dict[str, list[Any]]] = {}
    for item_id in sorted(claims):
        answer = api[item_id]
        if answer is None:
            missing.append(item_id)
            continue
        wrong = {f: [shown, answer[f]] for f, shown in claims[item_id].items() if shown != answer[f]}
        if wrong:
            differs[item_id] = wrong
    return Comparison(missing=missing, differs=differs)


def unrecorded(found: Comparison, manifest: dict[str, Any] | None) -> Comparison:
    """What ``found`` has that the committed manifest doesn't already record."""
    recorded_missing = set((manifest or {}).get("missing", []))
    recorded = (manifest or {}).get("differs", {})
    differs: dict[int, dict[str, list[Any]]] = {}
    for item_id, fields in found.differs.items():
        new = {f: pair for f, pair in fields.items() if recorded.get(str(item_id), {}).get(f) != pair}
        if new:
            differs[item_id] = new
    return Comparison(missing=[i for i in found.missing if i not in recorded_missing], differs=differs)

"""The committed record of a check: ``data/verification/{source}.json``."""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

from scripts.wow_verify.claim_source import Claims, ClaimSource
from scripts.wow_verify.compare import claims_hash
from scripts.wow_verify.comparison import Comparison

VERIFICATION_DIR_NAME = "verification"
CHECKED_AGAINST = "Blizzard Game Data API, static-forever-us, /data/wow/item/{id}"


def manifest_path(data_dir: Path, key: str) -> Path:
    return data_dir / VERIFICATION_DIR_NAME / f"{key}.json"


def read_manifest(data_dir: Path, key: str) -> dict[str, Any] | None:
    path = manifest_path(data_dir, key)
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def read_source(data_dir: Path, source: ClaimSource) -> tuple[str, Claims]:
    """The client build a source's files were generated from, and what they claim."""
    documents = [json.loads(path.read_text(encoding="utf-8")) for path in source.files(data_dir)]
    builds = sorted({str(document["clientBuild"]) for document in documents})
    if len(builds) != 1:
        raise SystemExit(f"{source.key}: its files name these client builds: {builds or 'none'}")
    return builds[0], source.claims(documents)


def write_manifest(
    data_dir: Path,
    key: str,
    *,
    api_build: str,
    client_build: str,
    claims: Claims,
    found: Comparison,
    verified_on: date,
) -> None:
    """One line per item that isn't confirmed, so a diff shows exactly what moved."""
    head = json.dumps({
        "checkedAgainst": CHECKED_AGAINST,
        "apiBuild": api_build,
        "clientBuild": client_build,
        "verifiedOn": verified_on.isoformat(),
        "fields": sorted({field for claim in claims.values() for field in claim}),
        "checked": len(claims),
        "claimsHash": claims_hash(claims),
        "missing": found.missing,
    }, separators=(",", ":"))[:-1]
    rows = ",\n".join(
        f"{json.dumps(str(item_id))}:{json.dumps(fields, ensure_ascii=False, separators=(',', ':'))}"
        for item_id, fields in found.differs.items()
    )
    differs = f"{{\n{rows}\n}}" if rows else "{}"
    path = manifest_path(data_dir, key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f'{head},"differs":{differs}}}\n', encoding="utf-8", newline="\n")

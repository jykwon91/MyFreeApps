"""CI's side of the item verification, without Blizzard credentials.

The manifests under ``data/verification/`` are written by
``python -m scripts.wow_verify.build``, which asks Blizzard. These tests require
them to describe the committed data, so data can't change without being checked
again.
"""
from __future__ import annotations

from pathlib import Path

import pytest

from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_verify.claim_source import ClaimSource
from scripts.wow_verify.claims import SOURCES
from scripts.wow_verify.compare import api_is_older, claims_hash
from scripts.wow_verify.coverage import NOT_CHECKED
from scripts.wow_verify.manifest import VERIFICATION_DIR_NAME, read_manifest, read_source

RERUN = "run `python -m scripts.wow_verify.build` in apps/mygamingassistant/backend and commit its output"


@pytest.mark.parametrize("source", SOURCES, ids=lambda s: s.key)
def test_the_manifest_matches_the_generated_data(source: ClaimSource) -> None:
    manifest = read_manifest(WOW_DATA_DIR, source.key)
    assert manifest is not None, f"{source.key} has never been checked: {RERUN}"
    client_build, claims = read_source(WOW_DATA_DIR, source)
    assert manifest["claimsHash"] == claims_hash(claims), f"{source.key} changed since it was checked: {RERUN}"
    assert manifest["clientBuild"] == client_build, f"{source.key} is from another client build: {RERUN}"
    assert manifest["checked"] == len(claims)
    assert set(manifest["missing"]) <= claims.keys()
    for item_id, fields in manifest["differs"].items():
        for field, (shown, _said) in fields.items():
            assert claims[int(item_id)][field] == shown
    if not api_is_older(manifest["apiBuild"], client_build):
        assert not manifest["missing"] and not manifest["differs"], "an API this new can't be overruled"


def test_the_vendor_page_facts_are_all_confirmed() -> None:
    manifest = read_manifest(WOW_DATA_DIR, "vendorItems")
    assert manifest is not None
    assert (manifest["missing"], manifest["differs"]) == ([], {})


def _generated_files() -> list[str]:
    paths = (p.relative_to(WOW_DATA_DIR) for p in WOW_DATA_DIR.rglob("*.json"))
    return sorted(p.as_posix() for p in paths if not {"classic", VERIFICATION_DIR_NAME} & set(p.parts[:-1]))


def _checked_files() -> set[str]:
    return {p.relative_to(WOW_DATA_DIR).as_posix() for s in SOURCES for p in s.files(Path(WOW_DATA_DIR))}


def _listed(path: str) -> str | None:
    return next((k for k in NOT_CHECKED if path == k or (k.endswith("/") and path.startswith(k))), None)


def test_every_generated_file_is_checked_or_says_why_not() -> None:
    checked = _checked_files()
    unaccounted = [p for p in _generated_files() if p not in checked and _listed(p) is None]
    assert unaccounted == [], "add a source in scripts/wow_verify/claims.py or a reason in coverage.py"


def test_no_reason_is_left_for_a_file_that_is_gone() -> None:
    used = {_listed(p) for p in _generated_files() if p not in _checked_files()}
    assert sorted(set(NOT_CHECKED) - used) == []

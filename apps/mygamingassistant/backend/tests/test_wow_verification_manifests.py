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


# Rows of items.json built before the armor fix, from a newer game cache than the one the fix was regenerated
# with: their armor still includes QualityModifier (106 equal the API's armor once it is taken off, 16 carry
# a priced extra-armor line instead). The next Forever refresh, run with the current game cache, rebuilds
# them; this set must then be emptied.
PENDING_ARMOR_REFRESH = frozenset({
    272498, 272499, 272500, 272501, 272504, 272505, 272506, 272507, 272508, 272510, 272513, 272514, 272515,
    272516, 272517, 272519, 272520, 272523, 272525, 272526, 272527, 272528, 272529, 272530, 272531, 272532,
    272533, 272534, 272536, 272539, 272554, 272558, 272559, 272560, 272561, 272570, 272572, 272574, 272575,
    272576, 272577, 272746, 272749, 272750, 272751, 272752, 272753, 272755, 272757, 272758, 272759, 272760,
    272761, 272762, 272763, 272764, 272765, 272766, 272768, 272771, 272772, 272774, 272775, 272776, 272777,
    272786, 272787, 272788, 272792, 272793, 272802, 272803, 272804, 272805, 272807, 272818, 272819, 272820,
    272821, 272823, 272824, 273337, 273345, 273391, 273392, 273393, 273394, 273395, 273396, 273399, 273400,
    273401, 273402, 273403, 273404, 273405, 273406, 273407, 273408, 273410, 273411, 273413, 273414, 273415,
    273416, 273418, 273419, 273421, 273422, 273423, 273424, 273426, 273427, 273429, 273431, 273433, 273434,
    273435, 273436, 274184, 274199, 274207,
})


def test_armor_differences_are_only_the_rows_awaiting_a_refresh() -> None:
    """Armor the site shows must equal the API's (``formula.armor_value`` is checked against it item by item in
    ``test_wow_armor_formula_vs_api.py``). The only armor differences left are rows that predate the formula
    fix; they stay flagged here until a refresh rebuilds them, and this list must then shrink to nothing."""
    manifest = read_manifest(WOW_DATA_DIR, "items")
    assert manifest is not None
    differing = {int(item_id) for item_id, fields in manifest["differs"].items() if "armor" in fields}
    assert differing == PENDING_ARMOR_REFRESH, (
        f"armor differs for {sorted(differing - PENDING_ARMOR_REFRESH)} beyond the pending list; "
        f"pending ids now matching the API: {sorted(PENDING_ARMOR_REFRESH - differing)}"
    )

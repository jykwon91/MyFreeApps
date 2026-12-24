"""The pack builder zones every callout through scripts/callouts_<map>.py and nothing else.

``build_cypher_pack`` used to carry eight hand-written per-map tables that disagreed with the
per-map modules on ~40 callouts, so a row's zone depended on which table it passed through.
These tests pin the single-source contract: no second table exists, and the builder's
resolver returns the module's zone for every callout of every map.
"""
import importlib.util
import json
import re
import sys
from pathlib import Path

import pytest

_DATA = Path(__file__).resolve().parent / "data"
_SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
_RAW = _SCRIPTS / "cypher-spans" / "_raw"

if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))

from lineup_callout_tables import CALLOUTS_BY_MAP


def _load_builder():
    """Import the builder by path: its directory name has a hyphen and scripts/ is no package."""
    spec = importlib.util.spec_from_file_location("_build_cypher_pack_under_test", _RAW / "build_cypher_pack.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_BUILDER = _load_builder()

# Every key the retired legacy_pack_zones.ZONES accepted (Bind excluded: retracted as an out-of-pool
# map, no per-map module), with the zone it gave; the keys the modules now deliberately reject, with
# the reason; and the keys whose zone the modules changed, as [legacy, now].
_LEGACY = json.loads((_DATA / "cypher_legacy_pack_zones.json").read_text(encoding="utf-8"))
_REJECTED = json.loads((_DATA / "cypher_legacy_rejected.json").read_text(encoding="utf-8"))
_CHANGED = json.loads((_DATA / "cypher_legacy_zone_changes.json").read_text(encoding="utf-8"))
_LEGACY_ROWS = [(m, k, z) for m, keys in _LEGACY.items() for k, z in keys.items()]


def _resolve(map_slug: str, name: str) -> str | None:
    return _BUILDER.zone(name, _BUILDER.zone_table(map_slug), [])


def test_no_second_zone_table_exists() -> None:
    assert not (_RAW / "legacy_pack_zones.py").exists()
    for path in _RAW.glob("*.py"):
        source = path.read_text(encoding="utf-8")
        assert "legacy_pack_zones" not in source, path.name
        assert "legacy_zone_maps" not in source, path.name
    assert not hasattr(_BUILDER, "ZONES")


def test_every_agent_config_has_no_per_map_table_switch() -> None:
    for agent, cfg in _BUILDER.AGENTS.items():
        assert "legacy_zone_maps" not in cfg, agent


@pytest.mark.parametrize("map_slug", sorted(CALLOUTS_BY_MAP))
def test_zone_table_is_the_per_map_module(map_slug: str) -> None:
    assert _BUILDER.zone_table(map_slug) == dict(CALLOUTS_BY_MAP[map_slug])


@pytest.mark.parametrize("map_slug", sorted(CALLOUTS_BY_MAP))
def test_resolver_equals_the_module_for_every_callout(map_slug: str) -> None:
    table = _BUILDER.zone_table(map_slug)
    for callout, expected in CALLOUTS_BY_MAP[map_slug]:
        unmapped: list[str] = []
        assert _BUILDER.zone(callout, table, unmapped) == expected, (map_slug, callout)
        assert unmapped == []


def test_map_without_a_module_aborts_instead_of_defaulting() -> None:
    with pytest.raises(SystemExit, match="no callout table"):
        _BUILDER.zone_table("bind")


def test_module_keys_survive_the_builders_normalisation() -> None:
    """A key the builder's norm() would rewrite can never be hit by an exact lookup."""
    for map_slug, entries in CALLOUTS_BY_MAP.items():
        for callout, _ in entries:
            assert _BUILDER.norm(callout) == callout, (map_slug, callout)
            assert re.fullmatch(r"[a-z0-9 ']+", callout), (map_slug, callout)


@pytest.mark.parametrize(("map_slug", "key", "legacy_zone"), _LEGACY_ROWS)
def test_a_name_the_legacy_table_accepted_still_resolves_or_is_documented_rejected(
    map_slug: str, key: str, legacy_zone: str,
) -> None:
    """A re-run cannot abort on a previously-accepted name unless it is on the rejected list."""
    got = _resolve(map_slug, key)
    if key in _REJECTED.get(map_slug, {}):
        assert got is None, f"{map_slug}/{key!r} is listed rejected but resolves to {got!r}"
        return
    assert got is not None, f"{map_slug}/{key!r} (legacy {legacy_zone}) aborts and is not on the rejected list"
    expected = _CHANGED.get(map_slug, {}).get(key, [legacy_zone, legacy_zone])
    assert expected[0] == legacy_zone
    assert got == expected[1], f"{map_slug}/{key!r}: legacy {legacy_zone}, documented {expected[1]}, got {got}"


def test_rejected_and_changed_lists_hold_no_stale_entries() -> None:
    for map_slug, keys in _REJECTED.items():
        for key, reason in keys.items():
            assert key in _LEGACY[map_slug], (map_slug, key)
            assert reason.strip(), (map_slug, key)
    for map_slug, keys in _CHANGED.items():
        table = dict(CALLOUTS_BY_MAP[map_slug])
        for key, (legacy_zone, now) in keys.items():
            assert key not in _REJECTED.get(map_slug, {}), (map_slug, key)
            assert table.get(key) == now != legacy_zone, (map_slug, key)


def test_a_zone_never_changes_through_the_suffix_fallback() -> None:
    """A legacy name reached through a shorter key must land where the legacy table put it."""
    for map_slug, key, legacy_zone in _LEGACY_ROWS:
        if key in _REJECTED.get(map_slug, {}) or key in dict(CALLOUTS_BY_MAP[map_slug]):
            continue
        assert _resolve(map_slug, key) == legacy_zone, (map_slug, key)


@pytest.mark.parametrize(("map_slug", "name", "zone"), [
    ("ascent", "A Stairs", "a-main"),
    ("sunset", "A Stairs", "a-main"),
    ("ascent", "B Stairs", "b-site"),
    ("lotus", "Mid Bend", "mid"),
    ("lotus", "C Bend", "c-site"),
])
def test_the_full_name_beats_a_bare_suffix_match(map_slug: str, name: str, zone: str) -> None:
    assert _resolve(map_slug, name) == zone


@pytest.mark.parametrize("map_slug", sorted(CALLOUTS_BY_MAP))
def test_a_site_lettered_name_never_falls_back_to_a_bare_word(map_slug: str) -> None:
    """"a stairs" once zoned b-site through the bare "stairs" row. With no row of its own it is unmapped."""
    table = dict(CALLOUTS_BY_MAP[map_slug])
    for bare in (k for k in table if " " not in k):
        for letter in "abc":
            name = f"{letter} {bare}"
            if name in table:
                continue
            assert _resolve(map_slug, name) is None, (map_slug, name)

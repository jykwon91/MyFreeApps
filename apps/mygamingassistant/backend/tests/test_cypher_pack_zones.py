"""The pack builder zones every callout through scripts/callouts_<map>.py and nothing else.

``build_cypher_pack`` used to carry eight hand-written per-map tables that disagreed with the
per-map modules on ~40 callouts, so a row's zone depended on which table it passed through.
These tests pin the single-source contract: no second table exists, and the builder's
resolver returns the module's zone for every callout of every map.
"""
import ast
import importlib.util
import json
import re
import subprocess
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
_REJECTED = _BUILDER.REJECTED_CALLOUTS  # the deny list the builder itself consults
_CHANGED = json.loads((_DATA / "cypher_legacy_zone_changes.json").read_text(encoding="utf-8"))
_LEGACY_ROWS = [(m, k, z) for m, keys in _LEGACY.items() for k, z in keys.items()]


def _resolve(map_slug: str, name: str) -> str | None:
    guard = map_slug in _BUILDER.SITE_LETTER_GUARD_MAPS
    return _BUILDER.zone(name, _BUILDER.zone_table(map_slug), [], guard, _BUILDER.REJECTED_CALLOUTS.get(map_slug, {}))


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
        assert _resolve(map_slug, callout) == expected, (map_slug, callout)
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
    """A re-run cannot drop a previously-accepted name as UNMAPPED_ZONE unless it is on the rejected list."""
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
        for key, (legacy_zone, now) in keys.items():
            assert key not in _REJECTED.get(map_slug, {}), (map_slug, key)
            assert key in dict(CALLOUTS_BY_MAP[map_slug]), f"{map_slug}/{key!r}: a documented change must be a module row, not a fallback"
            assert _resolve(map_slug, key) == now != legacy_zone, (map_slug, key)


def test_a_zone_never_changes_through_the_suffix_fallback() -> None:
    """A legacy name reached through a shorter key must land where the legacy table put it."""
    for map_slug, key, legacy_zone in _LEGACY_ROWS:
        if key in _REJECTED.get(map_slug, {}) or key in dict(CALLOUTS_BY_MAP[map_slug]):
            continue
        assert _resolve(map_slug, key) == legacy_zone, (map_slug, key)


@pytest.mark.parametrize(("map_slug", "name", "zone"), [
    ("ascent", "B Stairs", "b-site"),
    ("lotus", "C Bend", "c-site"),
    ("ascent", "A ledge above Market", "market"),  # the article "a", not a site letter
])
def test_the_full_name_beats_a_bare_suffix_match(map_slug: str, name: str, zone: str) -> None:
    assert _resolve(map_slug, name) == zone


@pytest.mark.parametrize(("map_slug", "name"), [("ascent", "A Stairs"), ("sunset", "A Stairs"), ("breeze", "A Cave")])
def test_a_rejected_stairs_or_cave_is_unmapped_not_read_through_a_bare_word(map_slug: str, name: str) -> None:
    assert _resolve(map_slug, name) is None


@pytest.mark.parametrize("map_slug", sorted(_BUILDER.SITE_LETTER_GUARD_MAPS))
def test_a_site_lettered_name_never_falls_back_to_a_bare_word(map_slug: str) -> None:
    """"a stairs" once zoned b-site through the bare "stairs" row. With no row of its own it is unmapped."""
    table = dict(CALLOUTS_BY_MAP[map_slug])
    for bare in (k for k in table if " " not in k):
        for letter in "abc":
            name = f"{letter} {bare}"
            if name in table:
                continue
            assert _resolve(map_slug, name) is None, (map_slug, name)


# The resolver exactly as it was on origin/main before the site-letter guard (no guard at all).
def _resolver_before_the_guard(raw, table, unmapped):
    for part in (re.split(r"\s[-–—]\s|[(,;:]", raw or "")[0], raw):
        n = _BUILDER.norm(part)
        if not n:
            continue
        if n in table:
            return table[n]
        best = None
        for k, v in table.items():
            if (n.startswith(k + " ") or n.endswith(" " + k) or f" {k} " in f" {n} ") \
                    and (best is None or len(k) > best[0]):
                best = (len(k), v)
        if best:
            return best[1]
    if _BUILDER.norm(raw):
        unmapped.append(raw)
    return None


def _prompt_strings() -> set[str]:
    """Every string literal in the CS2 generator scripts, whole and split at the usual separators."""
    found: set[str] = set()
    for path in _RAW.glob("gen_cs2_*_args.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and len(node.value) < 400:
                found.add(node.value)
                found.update(p.strip() for p in re.split(r"[\n/|,;:()>\u2013\u2014]+|\s-\s", node.value) if p.strip())
    return found


def test_cs2_and_abyss_resolution_is_unchanged_by_the_guard() -> None:
    """CS2 and Abyss callouts ("A Short", "B Apartments", "B Banana") resolve through bare words, as before."""
    unguarded = sorted(set(CALLOUTS_BY_MAP) - _BUILDER.SITE_LETTER_GUARD_MAPS)
    assert {"abyss", "ancient", "anubis", "cache", "dust2", "inferno", "mirage", "nuke"} <= set(unguarded)
    prompts = _prompt_strings()
    assert len(prompts) > 200
    checked = 0
    for map_slug in unguarded:
        table = _BUILDER.zone_table(map_slug)
        bare = [k for k in table if " " not in k]
        names = set(table) | prompts
        names |= {f"{letter} {word}" for letter in "abc" for word in bare}
        names |= {f"a ledge above {word}" for word in bare}
        for name in sorted(names):
            old, new = [], []
            assert _resolve(map_slug, name) == _resolver_before_the_guard(name, table, old), (map_slug, name)
            assert _BUILDER.zone(name, table, new, False) == _resolver_before_the_guard(name, table, []), (map_slug, name)
            assert new == old, (map_slug, name)
            checked += 1
    assert checked > 5000


def test_a_bare_word_still_zones_a_lettered_cs2_name() -> None:
    """The very names the guard must not touch: they resolve through the bare word on CS2 maps."""
    for map_slug in ("dust2", "mirage", "inferno"):
        table = _BUILDER.zone_table(map_slug)
        lettered = [f"{letter} {word}" for letter in "ab" for word in table if " " not in word
                    and f"{letter} {word}" not in table]
        assert any(_resolve(map_slug, name) is not None for name in lettered), map_slug


_FAILING_RUN = {"results": [{
    "item": {"map": "ascent", "nn": 1, "name": "x", "ability": "spycam", "caption": "c", "what": "w"},
    "status": "GATE_PASSED",
    "loc": {"ability": "spycam", "stand": [1.0, 2.0], "aim": [2.0, 3.0], "landing": [3.0, 4.0],
            "target": "Nowhere In Particular", "stand_loc": "A Site", "side": "attacker",
            "technique": "standing"},
}]}


def _run_builder(tmp_path: Path, *extra: str) -> tuple[subprocess.CompletedProcess[str], Path]:
    run = tmp_path / "run.json"
    out = tmp_path / "pack.json"
    run.write_text(json.dumps(_FAILING_RUN), encoding="utf-8")
    proc = subprocess.run(
        [sys.executable, str(_RAW / "build_cypher_pack.py"), str(run), "ascent", str(out), *extra],
        capture_output=True, text=True, check=False,
    )
    return proc, out


def test_the_builder_fails_and_writes_nothing_when_a_callout_is_unmapped(tmp_path: Path) -> None:
    proc, out = _run_builder(tmp_path)
    assert proc.returncode != 0
    assert "Nowhere In Particular".lower() in proc.stdout.lower()
    assert "callouts_ascent.py" in proc.stdout + proc.stderr
    assert not out.exists()


def test_allow_unmapped_ships_the_pack_without_the_dropped_rows(tmp_path: Path) -> None:
    proc, out = _run_builder(tmp_path, "--allow-unmapped")
    assert proc.returncode == 0, proc.stderr
    assert json.loads(out.read_text(encoding="utf-8"))["lineups"] == []


def test_every_rejected_name_is_unmapped_through_the_real_resolver() -> None:
    """All of them, in every map: the deny list is what keeps a fallback from zoning one somewhere else."""
    assert sum(len(v) for v in _REJECTED.values()) == 84
    for map_slug, names in _REJECTED.items():
        for name in names:
            unmapped: list[str] = []
            guard = map_slug in _BUILDER.SITE_LETTER_GUARD_MAPS
            got = _BUILDER.zone(name, _BUILDER.zone_table(map_slug), unmapped, guard, names)
            assert got is None and unmapped == [name], (map_slug, name, got)


def test_the_deny_list_is_what_stops_lotus_mid_bend_reading_as_c_site() -> None:
    """Without it "mid bend" falls through the bare "bend" row (C Bend): a silently wrong zone."""
    table = _BUILDER.zone_table("lotus")
    assert _BUILDER.zone("Mid Bend", table, [], True) == "c-site"
    assert _resolve("lotus", "Mid Bend") is None


def test_no_legacy_name_changes_zone_unless_it_is_a_documented_module_row_or_rejected() -> None:
    """The scan: a legacy key reaching a DIFFERENT zone by fallback is a silent mis-zone."""
    for map_slug, key, legacy_zone in _LEGACY_ROWS:
        if key in _REJECTED.get(map_slug, {}):
            continue
        got = _resolve(map_slug, key)
        if got != legacy_zone:
            assert key in dict(CALLOUTS_BY_MAP[map_slug]) and key in _CHANGED.get(map_slug, {}), (
                map_slug, key, legacy_zone, got)

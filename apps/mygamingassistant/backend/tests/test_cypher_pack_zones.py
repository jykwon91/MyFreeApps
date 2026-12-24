"""The pack builder zones every callout through scripts/callouts_<map>.py and nothing else.

``build_cypher_pack`` used to carry eight hand-written per-map tables that disagreed with the
per-map modules on ~40 callouts, so a row's zone depended on which table it passed through.
These tests pin the single-source contract: no second table exists, and the builder's
resolver returns the module's zone for every callout of every map.
"""
import importlib.util
import re
import sys
from pathlib import Path

import pytest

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

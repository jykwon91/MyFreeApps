"""Regression tests for the alembic migration DAG.

These run against the raw migration scripts (no live DB) so they fit the
default pytest suite. They lock in that the chain resolves to a single head
(currently ``0013``) and that every revision is reachable base → head — the
class of bug where a new migration's ``down_revision`` is stale after a
merge and silently orphans the chain.
"""
from __future__ import annotations

from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory

BACKEND_DIR = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="module")
def script_directory() -> ScriptDirectory:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    return ScriptDirectory.from_config(cfg)


def test_single_head_is_the_latest_revision(script_directory: ScriptDirectory) -> None:
    """The DAG must resolve to exactly one head and it must be the pinned one.

    Bump this pin (and add a down_revision assertion below) in the same PR
    that adds a new migration — same per-PR contract as the fixture
    conformance guards.
    """
    heads = script_directory.get_heads()
    assert len(heads) == 1, (
        f"Expected a single alembic head, got {len(heads)}: {heads}. "
        "Orphan heads usually mean a migration's down_revision is stale "
        "after a merge — rebase and re-point the down_revision."
    )
    assert heads[0] == "0076", (
        f"Expected head 0076 (add_operator_seed), "
        f"got {heads[0]}."
    )


def test_full_walk_from_base_reaches_head(
    script_directory: ScriptDirectory,
) -> None:
    """Every revision must be reachable by walking from base → head."""
    heads = script_directory.get_heads()
    assert heads, "No alembic heads found"
    head = heads[0]
    walked = {rev.revision for rev in script_directory.walk_revisions("base", head)}
    all_revs = {rev.revision for rev in script_directory.walk_revisions()}
    missing = all_revs - walked
    assert not missing, (
        f"Revisions not reachable from base→head: {sorted(missing)}. "
        "Likely caused by a stale down_revision pointer."
    )


def test_0008_down_revision_points_at_0007(
    script_directory: ScriptDirectory,
) -> None:
    """0008 must chain directly off 0007 (the screenshot-key repair)."""
    rev = script_directory.get_revision("0008")
    assert rev.down_revision == "0007"


def test_0009_down_revision_points_at_0008(
    script_directory: ScriptDirectory,
) -> None:
    """0009 must chain directly off 0008 (the CS2 polygon backfill)."""
    rev = script_directory.get_revision("0009")
    assert rev.down_revision == "0008"


def test_0010_down_revision_points_at_0009(
    script_directory: ScriptDirectory,
) -> None:
    """0010 must chain directly off 0009 (the lineup clip_url column)."""
    rev = script_directory.get_revision("0010")
    assert rev.down_revision == "0009"


def test_0011_down_revision_points_at_0010(
    script_directory: ScriptDirectory,
) -> None:
    """0011 must chain directly off 0010 (the lineup technique column)."""
    rev = script_directory.get_revision("0011")
    assert rev.down_revision == "0010"


def test_0012_down_revision_points_at_0011(
    script_directory: ScriptDirectory,
) -> None:
    """0012 must chain directly off 0011 (the lineup landing_clip_url column)."""
    rev = script_directory.get_revision("0012")
    assert rev.down_revision == "0011"


def test_0013_down_revision_points_at_0012(
    script_directory: ScriptDirectory,
) -> None:
    """0013 must chain directly off 0012 (removes cs2 decoy utility type)."""
    rev = script_directory.get_revision("0013")
    assert rev.down_revision == "0012"


def test_0014_down_revision_points_at_0013(
    script_directory: ScriptDirectory,
) -> None:
    """0014 must chain directly off 0013 (lineup stand/aim micro-clip columns)."""
    rev = script_directory.get_revision("0014")
    assert rev.down_revision == "0013"


def test_0015_down_revision_points_at_0014(
    script_directory: ScriptDirectory,
) -> None:
    """0015 must chain directly off 0014 (lineup clip *_original keys + trim offsets)."""
    rev = script_directory.get_revision("0015")
    assert rev.down_revision == "0014"


def test_0016_down_revision_points_at_0015(
    script_directory: ScriptDirectory,
) -> None:
    """0016 must chain directly off 0015 (lineup stand/aim micro-clip offsets)."""
    rev = script_directory.get_revision("0016")
    assert rev.down_revision == "0015"


def test_0017_down_revision_points_at_0016(
    script_directory: ScriptDirectory,
) -> None:
    """0017 must chain directly off 0016 (lineup.stand_ts + stand_localized_at)."""
    rev = script_directory.get_revision("0017")
    assert rev.down_revision == "0016"


def test_0018_down_revision_points_at_0017(
    script_directory: ScriptDirectory,
) -> None:
    """0018 must chain directly off 0017 (lineup.aim_ts + aim_localized_at)."""
    rev = script_directory.get_revision("0018")
    assert rev.down_revision == "0017"


def test_0019_down_revision_points_at_0018(
    script_directory: ScriptDirectory,
) -> None:
    """0019 must chain directly off 0018 (agent table + utility_type.agent_id)."""
    rev = script_directory.get_revision("0019")
    assert rev.down_revision == "0018"


def test_0020_down_revision_points_at_0019(
    script_directory: ScriptDirectory,
) -> None:
    """0020 must chain directly off 0019 (lineup.landing_screenshot_url poster still)."""
    rev = script_directory.get_revision("0020")
    assert rev.down_revision == "0019"


def test_0021_down_revision_points_at_0020(
    script_directory: ScriptDirectory,
) -> None:
    """0021 must chain directly off 0020 (utility_type.placement thrown/placed)."""
    rev = script_directory.get_revision("0021")
    assert rev.down_revision == "0020"


def test_0022_down_revision_points_at_0021(
    script_directory: ScriptDirectory,
) -> None:
    """0022 must chain directly off 0021 (game.kind + nullable side labels)."""
    rev = script_directory.get_revision("0022")
    assert rev.down_revision == "0021"


def test_0023_down_revision_points_at_0022(
    script_directory: ScriptDirectory,
) -> None:
    """0023 must chain directly off 0022 (daily_usage_counters)."""
    rev = script_directory.get_revision("0023")
    assert rev.down_revision == "0022"


def test_0024_down_revision_points_at_0023(
    script_directory: ScriptDirectory,
) -> None:
    """0024 must chain directly off 0023 (wow_map_capture)."""
    rev = script_directory.get_revision("0024")
    assert rev.down_revision == "0023"


def test_0025_down_revision_points_at_0024(
    script_directory: ScriptDirectory,
) -> None:
    """0025 must chain directly off 0024 (the WoW raid signup tables)."""
    rev = script_directory.get_revision("0025")
    assert rev.down_revision == "0024"


def test_0026_down_revision_points_at_0025(
    script_directory: ScriptDirectory,
) -> None:
    """0026 must chain directly off 0025 (raid event draft status)."""
    rev = script_directory.get_revision("0026")
    assert rev.down_revision == "0025"


def test_0027_down_revision_points_at_0026(
    script_directory: ScriptDirectory,
) -> None:
    """0027 must chain directly off 0026 (notification worker backoff + dm_fallback)."""
    rev = script_directory.get_revision("0027")
    assert rev.down_revision == "0026"


def test_0028_down_revision_points_at_0027(
    script_directory: ScriptDirectory,
) -> None:
    """0028 must chain directly off 0027 (signup spec + per-class saved specs)."""
    rev = script_directory.get_revision("0028")
    assert rev.down_revision == "0027"


def test_0029_down_revision_points_at_0028(
    script_directory: ScriptDirectory,
) -> None:
    """0029 must chain directly off 0028 (queued / bench / absence statuses)."""
    rev = script_directory.get_revision("0029")
    assert rev.down_revision == "0028"


def test_0030_down_revision_points_at_0029(
    script_directory: ScriptDirectory,
) -> None:
    """0030 must chain directly off 0029 (raid closed_at + last_pinged_at)."""
    rev = script_directory.get_revision("0030")
    assert rev.down_revision == "0029"


def test_0031_down_revision_points_at_0030(
    script_directory: ScriptDirectory,
) -> None:
    """0031 must chain directly off 0030 (raid leader / image / color for Raid: Edit)."""
    rev = script_directory.get_revision("0031")
    assert rev.down_revision == "0030"


def test_0032_down_revision_points_at_0031(
    script_directory: ScriptDirectory,
) -> None:
    """0032 must chain directly off 0031 (the roles a raid pings, from the create preview)."""
    rev = script_directory.get_revision("0032")
    assert rev.down_revision == "0031"


def test_0033_down_revision_points_at_0032(
    script_directory: ScriptDirectory,
) -> None:
    """0033 must chain directly off 0032 (a raid's role and class limits, from Raid: Edit)."""
    rev = script_directory.get_revision("0033")
    assert rev.down_revision == "0032"


def test_0034_to_0037_down_revisions(
    script_directory: ScriptDirectory,
) -> None:
    """0034 chains off 0033 (character names), 0035 off 0034 (sign-up notes), 0036 off 0035 (deadline),
    0037 off 0036 (repeating raids)."""
    revs = [script_directory.get_revision(rev) for rev in ("0034", "0035", "0036", "0037")]
    assert [rev.down_revision for rev in revs] == ["0033", "0034", "0035", "0036"]


def test_0049_down_revision_points_at_0048(
    script_directory: ScriptDirectory,
) -> None:
    """0049 (WoW feature requests) must chain directly off 0048 (auction-house prices)."""
    rev = script_directory.get_revision("0049")
    assert rev is not None
    assert rev.down_revision == "0048"


def test_0048_down_revision_points_at_0047(
    script_directory: ScriptDirectory,
) -> None:
    """0048 (WoW auction-house prices) must chain directly off 0047."""
    rev = script_directory.get_revision("0048")
    assert rev is not None
    assert rev.down_revision == "0047"


def test_0047_down_revision_points_at_0046(
    script_directory: ScriptDirectory,
) -> None:
    """0047 (refresh sessions) must chain directly off 0046."""
    rev = script_directory.get_revision("0047")
    assert rev is not None
    assert rev.down_revision == "0046"


def test_0046_down_revision_points_at_0045(
    script_directory: ScriptDirectory,
) -> None:
    """0046 (two-factor replay marker) must chain directly off 0045."""
    rev = script_directory.get_revision("0046")
    assert rev is not None
    assert rev.down_revision == "0045"


def test_0045_down_revision_points_at_0044(
    script_directory: ScriptDirectory,
) -> None:
    """0045 (session cutoff) must chain directly off 0044."""
    rev = script_directory.get_revision("0045")
    assert rev is not None
    assert rev.down_revision == "0044"


def test_0044_down_revision_points_at_0043(
    script_directory: ScriptDirectory,
) -> None:
    """0044 must chain directly off 0043 (a raid's groups and planner links, after the page's web id)."""
    rev = script_directory.get_revision("0044")
    assert rev.down_revision == "0043"


def test_0050_down_revision_points_at_0049(
    script_directory: ScriptDirectory,
) -> None:
    """0050 (server status history) must chain directly off 0049 (feature requests)."""
    rev = script_directory.get_revision("0050")
    assert rev is not None
    assert rev.down_revision == "0049"


def test_0051_down_revision_points_at_0050(
    script_directory: ScriptDirectory,
) -> None:
    """0051 (WoW prices US only) must chain directly off 0050 (server status history)."""
    rev = script_directory.get_revision("0051")
    assert rev is not None
    assert rev.down_revision == "0050"


def test_0053_down_revision_points_at_0052(
    script_directory: ScriptDirectory,
) -> None:
    """0053 (scheduler_job) must chain directly off 0052 (WoW prices per house)."""
    rev = script_directory.get_revision("0053")
    assert rev is not None
    assert rev.down_revision == "0052"


def test_0054_down_revision_points_at_0053(
    script_directory: ScriptDirectory,
) -> None:
    """0054 (wow_character_store) must chain directly off 0053 (scheduler_job)."""
    rev = script_directory.get_revision("0054")
    assert rev is not None
    assert rev.down_revision == "0053"


def test_0055_down_revision_points_at_0054(
    script_directory: ScriptDirectory,
) -> None:
    """0055 (wow_guild_roster) must chain directly off 0054 (wow_character_store)."""
    rev = script_directory.get_revision("0055")
    assert rev is not None
    assert rev.down_revision == "0054"


def test_0056_down_revision_points_at_0055(
    script_directory: ScriptDirectory,
) -> None:
    """0056 must chain directly off 0055 (per-faction reputation standings)."""
    rev = script_directory.get_revision("0056")
    assert rev.down_revision == "0055"


def test_0057_down_revision_points_at_0056(
    script_directory: ScriptDirectory,
) -> None:
    """0057 (wow_character talent_points) chains off 0056 (reputation)."""
    rev = script_directory.get_revision("0057")
    assert rev.down_revision == "0056"


def test_0058_down_revision_points_at_0057(
    script_directory: ScriptDirectory,
) -> None:
    """0058 (wow_character blizzard_updated_at) chains off 0057 (talent_points)."""
    rev = script_directory.get_revision("0058")
    assert rev.down_revision == "0057"


def test_0059_down_revision_points_at_0058(
    script_directory: ScriptDirectory,
) -> None:
    """0059 (wow_raid_dungeons) chains off 0058 (blizzard_updated_at)."""
    rev = script_directory.get_revision("0059")
    assert rev.down_revision == "0058"


def test_0060_down_revision_points_at_0059(
    script_directory: ScriptDirectory,
) -> None:
    """0060 (wow_price_feed_refresh_request) chains off 0059 (wow_raid_dungeons)."""
    rev = script_directory.get_revision("0060")
    assert rev.down_revision == "0059"


def test_0063_down_revision_points_at_0062(
    script_directory: ScriptDirectory,
) -> None:
    """0063 (wow_guild_milestone_dungeons_only) chains off 0062 (wow_guild_milestone)."""
    rev = script_directory.get_revision("0063")
    assert rev.down_revision == "0062"


def test_0061_down_revision_points_at_0060(
    script_directory: ScriptDirectory,
) -> None:
    """0061 (add_client_error_reports) chains off 0060 (wow_price_feed_refresh_request)."""
    rev = script_directory.get_revision("0061")
    assert rev.down_revision == "0060"


def test_0064_down_revision_points_at_0063(
    script_directory: ScriptDirectory,
) -> None:
    """0064 (completed dungeon runs) chains off 0063."""
    rev = script_directory.get_revision("0064")
    assert rev.down_revision == "0063"


def test_0065_down_revision_points_at_0064(
    script_directory: ScriptDirectory,
) -> None:
    """0065 (guild roster entries) chains off 0064."""
    rev = script_directory.get_revision("0065")
    assert rev.down_revision == "0064"


def test_0066_down_revision_points_at_0065(
    script_directory: ScriptDirectory,
) -> None:
    """0066 (sim baselines and results) chains off 0065."""
    rev = script_directory.get_revision("0066")
    assert rev.down_revision == "0065"


def test_0067_down_revision_points_at_0066(
    script_directory: ScriptDirectory,
) -> None:
    """0067 (sim resistance fights) chains off 0066."""
    rev = script_directory.get_revision("0067")
    assert rev.down_revision == "0066"


def test_0068_down_revision_points_at_0067(
    script_directory: ScriptDirectory,
) -> None:
    """0068 (raid notification delivery bookkeeping) chains off 0067."""
    rev = script_directory.get_revision("0068")
    assert rev.down_revision == "0067"


def test_0069_down_revision_points_at_0068(
    script_directory: ScriptDirectory,
) -> None:
    """0069 (source deleted_at) chains off 0068."""
    rev = script_directory.get_revision("0069")
    assert rev.down_revision == "0068"


def test_0070_down_revision_points_at_0069(
    script_directory: ScriptDirectory,
) -> None:
    """0070 (source_sync_job) chains off 0069."""
    rev = script_directory.get_revision("0070")
    assert rev.down_revision == "0069"


def test_0071_down_revision_points_at_0070(
    script_directory: ScriptDirectory,
) -> None:
    """0071 (ingestion_ledger) chains off 0070."""
    rev = script_directory.get_revision("0071")
    assert rev.down_revision == "0070"


def test_0072_down_revision_points_at_0071(
    script_directory: ScriptDirectory,
) -> None:
    """0072 (lineup classification_error_codes) chains off 0071."""
    rev = script_directory.get_revision("0072")
    assert rev.down_revision == "0071"


def test_0073_down_revision_points_at_0072(
    script_directory: ScriptDirectory,
) -> None:
    """0073 (wow_raid_finished_rendered) chains off 0072."""
    rev = script_directory.get_revision("0073")
    assert rev.down_revision == "0072"


def test_0074_down_revision_points_at_0073(
    script_directory: ScriptDirectory,
) -> None:
    """0074 (source_sync_job_abandoned_count) chains off 0073."""
    rev = script_directory.get_revision("0074")
    assert rev.down_revision == "0073"


def test_0075_down_revision_points_at_0074(
    script_directory: ScriptDirectory,
) -> None:
    """0075 (index_audit_logs_by_actor) chains off 0074."""
    rev = script_directory.get_revision("0075")
    assert rev.down_revision == "0074"


def test_0076_down_revision_points_at_0075(
    script_directory: ScriptDirectory,
) -> None:
    """0076 (add_operator_seed) chains off 0075."""
    rev = script_directory.get_revision("0076")
    assert rev.down_revision == "0075"

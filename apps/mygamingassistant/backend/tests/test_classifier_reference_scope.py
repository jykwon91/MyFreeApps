"""The classifier's reference set is scoped to the game BEFORE Claude is asked.

A CS2-scoped source must never be offered, or resolve to, Valorant maps/zones;
an unscoped source is the one explicit all-games case; a slug Claude returns
outside the offered set is surfaced, not dropped. The Anthropic SDK is mocked.
"""
from __future__ import annotations

import json
import logging
import uuid
from unittest.mock import MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.agent import Agent
from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.map_zone import MapZone
from app.models.game.utility_type import UtilityType
from app.repositories.game.reference_scope_error import ReferenceScopeError
from app.repositories.game.reference_repo import (
    load_all_games_reference_data,
    load_reference_data,
)
from app.services.classification.grid_classifier import classify_frames_for_lineup_decision
from app.services.classification.reference_scope import load_scoped_reference, validate_source_hints
from app.services.classification.scope_guards import CROSS_GAME_CONFIDENCE_PENALTY
from app.services.classification.single_image_classifier import classify_lineup

from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client

_SFX = uuid.uuid4().hex[:8]
_FRAMES = [b"\x89PNG", b"\x89PNG", b"\x89PNG"]


@pytest_asyncio.fixture
async def two_games(db: AsyncSession) -> dict[str, object]:
    """CS2- and Valorant-shaped games, each with a map, a zone and a utility."""
    out: dict[str, object] = {}
    for key, side_a, side_b in (("cs2", "T", "CT"), ("val", "Attacker", "Defender")):
        g = Game(slug=f"{key}-{_SFX}", name=key, side_a_label=side_a, side_b_label=side_b)
        db.add(g)
        await db.flush()
        m = Map(game_id=g.id, slug=f"{key}-map-{_SFX}", name=key)
        db.add(m)
        await db.flush()
        z = MapZone(map_id=m.id, slug=f"{key}-zone-{_SFX}", name=key)
        ut = UtilityType(game_id=g.id, slug=f"{key}-smoke-{_SFX}", name=key)
        db.add_all([z, ut])
        await db.flush()
        out[key] = g
        out[f"{key}_map"] = m
        out[f"{key}_zone"] = z
        out[f"{key}_ut"] = ut
    return out


def _response(payload: dict) -> MagicMock:
    block = MagicMock()
    block.text = json.dumps(payload)
    resp = MagicMock()
    resp.content = [block]
    return resp


async def _classify(db: AsyncSession, payload: dict, **hints: str):
    with (
        patch("app.services.classification.grid_classifier.settings") as s,
        patch(CLASSIFIER_CALL_PATCH) as cls,
    ):
        s.anthropic_api_key = "sk-test"
        s.claude_classifier_model = "claude-haiku-4-5-20251001"
        client = async_anthropic_client()
        cls.return_value = client
        client.messages.create.return_value = _response(payload)
        result = await classify_frames_for_lineup_decision(
            db, frames=_FRAMES, chapter_title="t", attribution_author="a", **hints
        )
    call = client.messages.create.call_args  # None when the scope failed before Claude
    return result, (call.kwargs if call else None)


def _payload(game: str, map_: str, zone: str, ut: str) -> dict:
    return {
        "is_lineup": True, "best_stand_index": 1, "best_aim_index": 2,
        "game_slug": game, "map_slug": map_, "target_zone_slug": zone,
        "stand_zone_slug": None, "side": "side_a", "utility_type_slug": ut,
        "aim_anchor_x": 0.5, "aim_anchor_y": 0.5, "confidence": 0.9, "reasoning": "r",
    }


async def test_load_reference_data_is_scoped_to_one_game(db, two_games):
    ref = await load_reference_data(db, two_games["cs2"].id)
    assert [g["slug"] for g in ref["games"]] == [f"cs2-{_SFX}"]
    assert {m["game_slug"] for m in ref["maps"]} == {f"cs2-{_SFX}"}
    assert {u["game_slug"] for u in ref["utility_types"]} == {f"cs2-{_SFX}"}
    assert not any(z["slug"].startswith("val-") for m in ref["maps"] for z in m["zones"])


async def test_load_reference_data_unknown_game_is_loud(db):
    with pytest.raises(ReferenceScopeError):
        await load_reference_data(db, uuid.uuid4())


async def test_load_reference_data_companion_game_is_loud(db):
    g = Game(slug=f"comp-{_SFX}", name="c", kind="companion")
    db.add(g)
    await db.flush()
    with pytest.raises(ReferenceScopeError):
        await load_reference_data(db, g.id)


async def test_all_games_path_is_explicit_and_includes_both(db, two_games):
    ref = await load_all_games_reference_data(db)
    slugs = {g["slug"] for g in ref["games"]}
    assert {f"cs2-{_SFX}", f"val-{_SFX}"} <= slugs


async def test_scope_precedence_and_pinning(db, two_games):
    ref, pinned = await load_scoped_reference(db, game_hint=f"cs2-{_SFX}")
    assert pinned == f"cs2-{_SFX}" and len(ref["games"]) == 1

    # A map hint wins over a conflicting game hint.
    ref, pinned = await load_scoped_reference(
        db, game_hint=f"cs2-{_SFX}", map_hint=f"val-map-{_SFX}"
    )
    assert pinned == f"val-{_SFX}"

    # The row's own game narrows the set but is not pinned on Claude's answer.
    ref, pinned = await load_scoped_reference(db, fallback_game_id=two_games["cs2"].id)
    assert pinned is None and len(ref["games"]) == 1

    ref, pinned = await load_scoped_reference(db)
    assert pinned is None and len(ref["games"]) > 1


async def _classify_single(db: AsyncSession, payload: dict, **hints: str):
    """Run the single-image classifier on a lineup row with the SDK mocked."""
    lineup = Lineup(
        title="t", chapter_title="t", attribution_author="a",
        stand_screenshot_url="pending/v/0-stand.png",
        aim_screenshot_url="pending/v/0-aim.png", status="pending_review",
    )
    db.add(lineup)
    await db.flush()
    with (
        patch(
            "app.services.classification.single_image_classifier.fetch_screenshot_bytes",
            return_value=b"\x89PNG",
        ),
        patch("app.services.classification.single_image_classifier.settings") as s,
        patch(CLASSIFIER_CALL_PATCH) as cls,
    ):
        s.anthropic_api_key = "sk-test"
        s.claude_classifier_model = "claude-haiku-4-5-20251001"
        cls.return_value = async_anthropic_client()
        cls.return_value.messages.create.return_value = _response(payload)
        return await classify_lineup(db, lineup.id, **hints)


async def _classify_grid(db: AsyncSession, payload: dict, **hints: str):
    result, _ = await _classify(db, payload, **hints)
    return result


_CLASSIFIERS = [pytest.param(_classify_grid, id="grid"), pytest.param(_classify_single, id="single")]


@pytest.mark.parametrize(
    ("hints", "scope"),
    [
        ({"game_hint": "nope-game"}, "game_hint"),
        ({"map_hint": "nope-map"}, "map_hint"),
        ({"agent_hint": "nope-agent"}, "agent_hint"),
    ],
)
async def test_unknown_hint_is_loud_not_all_games(db, two_games, hints, scope):
    with pytest.raises(ReferenceScopeError) as exc_info:
        await load_scoped_reference(db, **hints)
    assert exc_info.value.code == f"reference_scope_error:{scope}"


async def test_validate_source_hints_rejects_unknown_agent_beside_valid_map(db, two_games):
    with pytest.raises(ReferenceScopeError) as exc_info:
        await validate_source_hints(
            db, map_hint=f"val-map-{_SFX}", game_hint=f"val-{_SFX}", agent_hint="nope-agent"
        )
    assert exc_info.value.code == "reference_scope_error:agent_hint"


async def test_validate_source_hints_accepts_known_agent_beside_valid_map(db, two_games):
    db.add(Agent(game_id=two_games["val"].id, slug=f"sova-{_SFX}", name="Sova"))
    await db.flush()
    await validate_source_hints(
        db, map_hint=f"val-map-{_SFX}", agent_hint=f"sova-{_SFX}"
    )


@pytest.mark.parametrize("classify", _CLASSIFIERS)
@pytest.mark.parametrize(
    ("hints", "scope"),
    [({"map_hint": "nope-map"}, "map_hint"), ({"game_hint": "nope-game"}, "game_hint")],
)
async def test_scope_failure_result_has_a_stable_code_and_detail_in_reasoning(
    db, two_games, classify, hints, scope
):
    payload = _payload(
        f"cs2-{_SFX}", f"cs2-map-{_SFX}", f"cs2-zone-{_SFX}", f"cs2-smoke-{_SFX}"
    )
    result = await classify(db, payload, **hints)

    assert result.success is False
    assert result.error_codes == [f"reference_scope_error:{scope}"]
    assert "nope-" in result.reasoning


async def test_cs2_source_with_valorant_slugs_does_not_resolve_valorant_zones(
    db, two_games, caplog
):
    """CS2-pinned source; Claude answers entirely in Valorant slugs."""
    payload = _payload(
        f"val-{_SFX}", f"val-map-{_SFX}", f"val-zone-{_SFX}", f"val-smoke-{_SFX}"
    )
    with caplog.at_level(logging.WARNING):
        result, kwargs = await _classify(db, payload, game_hint=f"cs2-{_SFX}")

    # Valorant was never offered to the model.
    prompt = json.dumps(kwargs["messages"])
    assert f"val-zone-{_SFX}" not in prompt and f"cs2-zone-{_SFX}" in prompt

    assert result.success and result.is_lineup
    assert result.suggested_game_id == two_games["cs2"].id
    assert result.suggested_map_id is None
    assert result.suggested_target_zone_id is None
    assert result.suggested_utility_type_id is None
    assert f"game_hint_override:claude=val-{_SFX}:forced=cs2-{_SFX}" in result.error_codes
    # map, zone and utility did not resolve and are counted + logged
    assert result.unresolved_slug_count == 3
    assert any(
        "outside the reference set" in r.message and f"game=cs2-{_SFX}" in r.message
        and "unresolved=3" in r.message
        for r in caplog.records if r.levelno == logging.WARNING
    )


async def test_cs2_source_with_cs2_slugs_resolves_and_counts_zero(db, two_games):
    payload = _payload(
        f"cs2-{_SFX}", f"cs2-map-{_SFX}", f"cs2-zone-{_SFX}", f"cs2-smoke-{_SFX}"
    )
    result, _ = await _classify(db, payload, game_hint=f"cs2-{_SFX}")
    assert result.suggested_target_zone_id == two_games["cs2_zone"].id
    assert result.suggested_map_id == two_games["cs2_map"].id
    assert result.unresolved_slug_count == 0


async def test_unscoped_source_offers_every_game(db, two_games):
    payload = _payload(
        f"val-{_SFX}", f"val-map-{_SFX}", f"val-zone-{_SFX}", f"val-smoke-{_SFX}"
    )
    result, kwargs = await _classify(db, payload)
    prompt = json.dumps(kwargs["messages"])
    assert f"val-zone-{_SFX}" in prompt and f"cs2-zone-{_SFX}" in prompt
    assert result.suggested_target_zone_id == two_games["val_zone"].id


async def test_reclassify_stores_the_codes_on_the_lineup(db, two_games):
    payload = _payload(f"cs2-{_SFX}", f"cs2-map-{_SFX}", "made-up-zone", f"cs2-smoke-{_SFX}")
    result = await _classify_single(db, payload, game_hint=f"cs2-{_SFX}")
    lineup = (await db.execute(select(Lineup))).scalars().one()

    assert any(c.startswith("unresolved_slug:target_zone:made-up-zone") for c in result.error_codes)
    assert lineup.classification_error_codes == result.error_codes


async def test_unresolved_slug_on_unknown_slug_is_surfaced(db, two_games, caplog):
    payload = _payload(f"cs2-{_SFX}", f"cs2-map-{_SFX}", "made-up-zone", f"cs2-smoke-{_SFX}")
    with caplog.at_level(logging.WARNING):
        result, _ = await _classify(db, payload, game_hint=f"cs2-{_SFX}")
    assert result.suggested_target_zone_id is None
    assert result.unresolved_slug_count == 1
    assert any("unresolved_slug:target_zone:made-up-zone" in c for c in result.error_codes)
    assert any("made-up-zone" in r.message for r in caplog.records)


async def test_map_slug_shared_by_two_games_cannot_scope_a_source(db):
    from app.repositories.game.reference_repo import get_game_slug_for_map

    for key in ("a", "b"):
        g = Game(slug=f"shared-{key}-{_SFX}", name=key, side_a_label="T", side_b_label="CT")
        db.add(g)
        await db.flush()
        db.add(Map(game_id=g.id, slug=f"shared-map-{_SFX}", name="m"))
    await db.flush()
    with pytest.raises(ReferenceScopeError, match="exists in 2 games"):
        await get_game_slug_for_map(db, f"shared-map-{_SFX}")


async def test_source_game_hint_rejects_companion_game(db):
    from app.repositories.game.reference_repo import game_slug_exists

    db.add(Game(slug=f"comp2-{_SFX}", name="c", kind="companion"))
    await db.flush()
    assert await game_slug_exists(db, f"comp2-{_SFX}") is False


async def test_map_hint_game_disagreement_logs_and_map_wins(db, two_games, caplog):
    with caplog.at_level(logging.WARNING):
        _, pinned = await load_scoped_reference(
            db, game_hint=f"cs2-{_SFX}", map_hint=f"val-map-{_SFX}"
        )
    assert pinned == f"val-{_SFX}"
    assert any("disagrees with game_hint" in r.message for r in caplog.records)


async def test_game_override_reduces_confidence_and_emits_code():
    from app.services.classification.scope_guards import (
        CROSS_GAME_CONFIDENCE_PENALTY,
        apply_game_scope,
        apply_map_hint,
    )

    parsed = {"game_slug": "valorant", "map_slug": "mirage", "confidence": 0.9}
    failures: list[str] = []
    codes: list[str] = []
    out = apply_game_scope(parsed, "cs2", failures, codes)
    assert out["game_slug"] == "cs2"
    assert out["confidence"] == pytest.approx(0.9 - CROSS_GAME_CONFIDENCE_PENALTY)
    assert codes == ["game_hint_override:claude=valorant:forced=cs2"]
    assert parsed["confidence"] == 0.9  # input never mutated

    ref = {"maps": [{"slug": "mirage", "game_slug": "cs2", "zones": []}]}
    codes = []
    out = apply_map_hint(parsed, ref, "mirage", [], codes)
    assert out["game_slug"] == "cs2"
    assert out["confidence"] == pytest.approx(0.9 - CROSS_GAME_CONFIDENCE_PENALTY)
    assert "game_hint_override:claude=valorant:forced=cs2" in codes

    # Same game: no override code, no penalty.
    same = {"game_slug": "cs2", "map_slug": "mirage", "confidence": 0.9}
    codes = []
    out = apply_map_hint(same, ref, "mirage", [], codes)
    assert out["confidence"] == 0.9 and codes == []


@pytest.mark.parametrize("classify", _CLASSIFIERS)
@pytest.mark.parametrize("pin", ["map_hint", "game_hint"])
async def test_cross_game_penalty_is_applied_once_when_a_hint_pins_the_game(
    db, two_games, classify, pin
):
    """Claude answers in Valorant slugs for a CS2-pinned source: one penalty, not two."""
    payload = _payload(
        f"val-{_SFX}", f"val-map-{_SFX}", f"val-zone-{_SFX}", f"val-smoke-{_SFX}"
    )
    hints = {pin: f"cs2-map-{_SFX}" if pin == "map_hint" else f"cs2-{_SFX}"}
    result = await classify(db, payload, **hints)

    assert result.success
    assert result.confidence == pytest.approx(0.9 - CROSS_GAME_CONFIDENCE_PENALTY)
    assert sum(c.startswith("game_hint_override:") for c in result.error_codes) == 1


@pytest.mark.parametrize("classify", _CLASSIFIERS)
async def test_cross_game_penalty_is_applied_once_on_the_unpinned_path(
    db, two_games, classify
):
    """No hint: Claude names CS2 but a Valorant map; the consistency guard penalises once."""
    payload = _payload(
        f"cs2-{_SFX}", f"val-map-{_SFX}", f"cs2-zone-{_SFX}", f"cs2-smoke-{_SFX}"
    )
    result = await classify(db, payload)

    assert result.success
    assert result.confidence == pytest.approx(0.9 - CROSS_GAME_CONFIDENCE_PENALTY)
    assert sum(c.startswith("cross_game_rejected:") for c in result.error_codes) == 1


@pytest.mark.parametrize("classify", _CLASSIFIERS)
async def test_no_penalty_when_the_answer_matches_the_pinned_game(db, two_games, classify):
    payload = _payload(
        f"cs2-{_SFX}", f"cs2-map-{_SFX}", f"cs2-zone-{_SFX}", f"cs2-smoke-{_SFX}"
    )
    result = await classify(db, payload, map_hint=f"cs2-map-{_SFX}")
    assert result.confidence == pytest.approx(0.9)

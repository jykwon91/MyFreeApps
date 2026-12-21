"""Every source in the committed lineup pack carries usable, consistent scope hints.

The pack is the deploy path for sources, and an unusable hint now skips every
chapter of that source at ingest (``ReferenceScopeError``), so a bad hint must
fail here rather than in production.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

_PACK = Path(__file__).resolve().parent.parent / "data" / "lineup_library.json"


@pytest.fixture(scope="module")
def pack() -> dict:
    return json.loads(_PACK.read_text())


def test_every_source_has_map_and_game_hint(pack):
    missing = [
        s["id"]
        for s in pack["sources"]
        if not (s["config_json"].get("map_hint") and s["config_json"].get("game_hint"))
    ]
    assert missing == []


async def test_every_source_hint_resolves_consistently(pack, db):
    from app.repositories.game.reference_repo import (
        get_game_id_for_agent_slug,
        get_game_slug_for_map,
        load_reference_data,
    )
    from app.repositories.game import game_repo
    from app.services.game.fixture_loader import load_fixtures

    await load_fixtures(db)
    bad: list[str] = []
    for s in pack["sources"]:
        cfg = s["config_json"]
        map_game = await get_game_slug_for_map(db, cfg["map_hint"])
        if map_game != cfg["game_hint"]:
            bad.append(f"{s['id']}: map {cfg['map_hint']} is in {map_game}, game_hint {cfg['game_hint']}")
            continue
        game = await game_repo.get_game_by_slug(db, cfg["game_hint"])
        if game is None or game.kind != "lineups":
            bad.append(f"{s['id']}: game_hint {cfg['game_hint']} is not a lineup game")
            continue
        await load_reference_data(db, game.id)
        agent = cfg.get("agent_hint")
        if agent and await get_game_id_for_agent_slug(db, agent) != game.id:
            bad.append(f"{s['id']}: agent {agent} is not a {cfg['game_hint']} agent")
    assert bad == []

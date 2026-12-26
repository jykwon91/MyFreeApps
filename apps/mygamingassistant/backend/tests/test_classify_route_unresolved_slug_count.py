"""POST /api/lineups/{id}/classify reports how many slugs fell outside the reference set.

Runs the real classifier (Anthropic mocked) through the service and route, so
``unresolved_slug_count`` is proven to survive from the classifier to the response.
"""
from __future__ import annotations

import json
import uuid
from unittest.mock import MagicMock, patch

import pytest
import pytest_asyncio
from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client
from fastapi_users.password import PasswordHelper
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.map_zone import MapZone
from app.models.game.utility_type import UtilityType
from app.models.user.user import User

_SFX = uuid.uuid4().hex[:8]


@pytest_asyncio.fixture
async def authed(client: AsyncClient, db: AsyncSession) -> AsyncClient:
    email, password = f"classify-{_SFX}@example.com", "testpassword123!"
    db.add(
        User(
            email=email,
            hashed_password=PasswordHelper().hash(password),
            is_verified=True,
            is_active=True,
        )
    )
    await db.flush()
    resp = await client.post(
        "/api/auth/jwt/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert resp.status_code == 200, resp.text
    client.headers["Authorization"] = f"Bearer {resp.json()['access_token']}"
    return client


@pytest_asyncio.fixture
async def lineup(db: AsyncSession) -> Lineup:
    game = Game(slug=f"g-{_SFX}", name="g", side_a_label="T", side_b_label="CT")
    db.add(game)
    await db.flush()
    game_map = Map(game_id=game.id, slug=f"m-{_SFX}", name="m")
    db.add(game_map)
    await db.flush()
    db.add_all(
        [
            MapZone(map_id=game_map.id, slug=f"z-{_SFX}", name="z"),
            UtilityType(game_id=game.id, slug=f"smoke-{_SFX}", name="s"),
        ]
    )
    row = Lineup(
        game_id=game.id,
        map_id=game_map.id,
        title="t",
        chapter_title="t",
        attribution_author="a",
        stand_screenshot_url="pending/v/0-stand.png",
        aim_screenshot_url="pending/v/0-aim.png",
        status="pending_review",
    )
    db.add(row)
    await db.flush()
    return row


def _anthropic_response(payload: dict) -> MagicMock:
    block = MagicMock()
    block.text = json.dumps(payload)
    resp = MagicMock()
    resp.content = [block]
    return resp


@pytest.mark.parametrize(("zone_slug", "expected"), [(f"z-{_SFX}", 0), ("made-up-zone", 1)])
async def test_classify_response_carries_unresolved_slug_count(
    authed: AsyncClient, lineup: Lineup, zone_slug: str, expected: int
):
    payload = {
        "game_slug": f"g-{_SFX}",
        "map_slug": f"m-{_SFX}",
        "target_zone_slug": zone_slug,
        "stand_zone_slug": None,
        "side": "side_a",
        "utility_type_slug": f"smoke-{_SFX}",
        "aim_anchor_x": 0.5,
        "aim_anchor_y": 0.5,
        "confidence": 0.9,
        "reasoning": "r",
    }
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
        cls.return_value.messages.create.return_value = _anthropic_response(payload)
        resp = await authed.post(f"/api/lineups/{lineup.id}/classify")

    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["unresolved_slug_count"] == expected

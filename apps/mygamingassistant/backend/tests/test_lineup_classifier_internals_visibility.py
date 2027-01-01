"""The classifier's reasoning and flags are review-queue internals: anonymous readers never get them.

``GET /api/lineups`` and ``GET /api/lineups/{id}`` are public; the operator's review queue
(``/pending``, ``/{id}/admin``) is the only place the reasoning text and flag codes are shown.
"""
from __future__ import annotations

import uuid
from unittest.mock import MagicMock, patch

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.map_zone import MapZone
from app.models.game.utility_type import UtilityType
from app.models.user.user import User

REASONING = "The throw lands near a-long, confidence from the minimap."
CODES = ["map_hint_override", "unresolved_slug:target_zone:x"]


@pytest.fixture(autouse=True)
def mock_storage():
    mock = MagicMock()
    mock.bucket = settings.minio_bucket
    mock.generate_presigned_url.return_value = "https://minio.example.com/signed-read-url"
    with (
        patch("app.services.game.lineup_service.get_storage", return_value=mock),
        patch("app.services.game.lineup_url_signing.get_storage", return_value=mock),
    ):
        yield mock


@pytest_asyncio.fixture
async def flagged(db: AsyncSession) -> Lineup:
    game = Game(slug="vis-game", name="Vis Game", side_a_label="T", side_b_label="CT")
    db.add(game)
    await db.flush()
    map_obj = Map(game_id=game.id, slug="vis-map", name="Vis Map")
    db.add(map_obj)
    await db.flush()
    zone = MapZone(map_id=map_obj.id, slug="a-site", name="A", polygon_points=[])
    util = UtilityType(game_id=game.id, slug="smoke", name="Smoke")
    db.add_all([zone, util])
    await db.flush()
    row = Lineup(
        id=uuid.uuid4(),
        game_id=game.id,
        map_id=map_obj.id,
        target_zone_id=zone.id,
        stand_zone_id=zone.id,
        utility_type_id=util.id,
        side="side_a",
        title="flagged",
        status="accepted",
        classification_confidence=0.4,
        classification_reasoning=REASONING,
        classification_error_codes=CODES,
    )
    db.add(row)
    await db.flush()
    return row


@pytest_asyncio.fixture
async def operator(client: AsyncClient, db: AsyncSession) -> AsyncClient:
    from fastapi_users.password import PasswordHelper

    email, password = "internals-visibility@example.com", "testpassword123!"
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


@pytest.mark.asyncio
async def test_public_list_hides_reasoning_and_codes(client: AsyncClient, flagged: Lineup):
    resp = await client.get("/api/lineups?game_slug=vis-game")

    assert resp.status_code == 200, resp.text
    [row] = [r for r in resp.json() if r["id"] == str(flagged.id)]
    assert row["classification_reasoning"] is None
    assert row["classification_error_codes"] == []


@pytest.mark.asyncio
async def test_public_detail_hides_reasoning_and_codes(client: AsyncClient, flagged: Lineup):
    resp = await client.get(f"/api/lineups/{flagged.id}")

    assert resp.status_code == 200, resp.text
    assert resp.json()["classification_reasoning"] is None
    assert resp.json()["classification_error_codes"] == []


@pytest.mark.asyncio
async def test_admin_detail_returns_reasoning_and_codes(operator: AsyncClient, flagged: Lineup):
    resp = await operator.get(f"/api/lineups/{flagged.id}/admin")

    assert resp.status_code == 200, resp.text
    assert resp.json()["classification_reasoning"] == REASONING
    assert resp.json()["classification_error_codes"] == CODES


@pytest.mark.asyncio
async def test_review_queue_returns_reasoning_and_codes(operator: AsyncClient, db: AsyncSession, flagged: Lineup):
    flagged.status = "pending_review"
    await db.flush()

    resp = await operator.get("/api/lineups/pending")

    assert resp.status_code == 200, resp.text
    [row] = [r for r in resp.json()["items"] if r["id"] == str(flagged.id)]
    assert row["classification_reasoning"] == REASONING
    assert row["classification_error_codes"] == CODES

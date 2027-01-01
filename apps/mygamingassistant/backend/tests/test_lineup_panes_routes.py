"""Route-level contract for ``/api/lineups/{id}/panes/{pane}/...`` (app/api/lineup_panes.py).

Covers every route in the module: operator-only gating, the 404 on a missing
lineup, and that each handler reaches its service (the service's own 400 /
validation answers prove the call went through, without ffmpeg or MinIO).
"""
from __future__ import annotations

import uuid
from unittest.mock import MagicMock, patch

import pytest
import pytest_asyncio
from fastapi_users.password import PasswordHelper
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.user.user import User

_SFX = uuid.uuid4().hex[:8]
_MISSING = "00000000-0000-0000-0000-000000000000"

_UPLOAD_BODY = {"kind": "still", "content_type": "image/png", "content_length": 1024}
_CONFIRM_BODY = {"kind": "still", "object_key": "edits/other-lineup/stand-still-x.png"}
_TRIM_BODY = {"start_offset_s": 0.0, "end_offset_s": 1.0}
_SHIFT_BODY = {"offset_s": 0.5}

# (route suffix, request body) for every route in lineup_panes.py.
_ROUTES = [
    ("stand/upload-url", _UPLOAD_BODY),
    ("stand/confirm", _CONFIRM_BODY),
    ("throw/trim", _TRIM_BODY),
    ("throw/widen-source", None),
    ("stand/shift-window", _SHIFT_BODY),
]


@pytest_asyncio.fixture
async def authed(client: AsyncClient, db: AsyncSession) -> AsyncClient:
    email, password = f"panes-{_SFX}@example.com", "testpassword123!"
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


@pytest.mark.parametrize("suffix, body", _ROUTES)
async def test_pane_routes_require_auth(client: AsyncClient, suffix: str, body: dict | None) -> None:
    resp = await client.post(f"/api/lineups/{_MISSING}/panes/{suffix}", json=body)
    assert resp.status_code in (401, 403), resp.text


@pytest.mark.parametrize(
    "suffix, body", [route for route in _ROUTES if not route[0].endswith("upload-url")]
)
async def test_pane_routes_404_on_missing_lineup(
    authed: AsyncClient, suffix: str, body: dict | None
) -> None:
    resp = await authed.post(f"/api/lineups/{_MISSING}/panes/{suffix}", json=body)
    assert resp.status_code == 404, resp.text
    assert resp.json()["detail"] == "Lineup not found"


async def test_upload_url_returns_presigned_put_and_edit_key(authed: AsyncClient) -> None:
    storage = MagicMock()
    lineup_id = uuid.uuid4()
    with (
        patch("app.services.game.pane_upload_service.get_storage", return_value=storage),
        patch(
            "app.services.game.pane_upload_service.presigned_put_url",
            return_value="https://minio.example.com/signed-put-url",
        ),
    ):
        resp = await authed.post(
            f"/api/lineups/{lineup_id}/panes/stand/upload-url", json=_UPLOAD_BODY
        )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["upload_url"] == "https://minio.example.com/signed-put-url"
    assert body["object_key"].startswith(f"edits/{lineup_id}/stand-still-")


async def test_upload_url_rejects_invalid_pane_kind(authed: AsyncClient) -> None:
    resp = await authed.post(
        f"/api/lineups/{uuid.uuid4()}/panes/throw/upload-url", json=_UPLOAD_BODY
    )
    assert resp.status_code == 400, resp.text


async def test_confirm_rejects_object_key_from_another_lineup(
    authed: AsyncClient, lineup: Lineup
) -> None:
    resp = await authed.post(
        f"/api/lineups/{lineup.id}/panes/stand/confirm", json=_CONFIRM_BODY
    )
    assert resp.status_code == 400, resp.text
    assert f"edits/{lineup.id}/" in resp.json()["detail"]


async def test_trim_rejects_pane_outside_allow_list(authed: AsyncClient, lineup: Lineup) -> None:
    resp = await authed.post(f"/api/lineups/{lineup.id}/panes/stand/trim", json=_TRIM_BODY)
    assert resp.status_code == 400, resp.text


async def test_widen_source_rejects_pane_outside_allow_list(
    authed: AsyncClient, lineup: Lineup
) -> None:
    resp = await authed.post(f"/api/lineups/{lineup.id}/panes/stand/widen-source")
    assert resp.status_code == 400, resp.text


async def test_shift_window_rejects_pane_outside_allow_list(
    authed: AsyncClient, lineup: Lineup
) -> None:
    resp = await authed.post(
        f"/api/lineups/{lineup.id}/panes/throw/shift-window", json=_SHIFT_BODY
    )
    assert resp.status_code == 400, resp.text

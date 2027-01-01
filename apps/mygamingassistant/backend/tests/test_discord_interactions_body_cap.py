"""``POST /discord/interactions`` reads at most ``MAX_BODY_BYTES`` whatever the content type.

The JSON body cap only covers ``application/json``; without a cap of its own the route's
signature check would buffer a ``text/plain`` body of any size before rejecting it.
"""
import json

import pytest
from httpx import AsyncClient

from app.core.discord_interactions_limits import INTERACTIONS_PATH, MAX_BODY_BYTES

from discord_raid_harness import signed_headers

PING = {"type": 1}


@pytest.mark.asyncio
@pytest.mark.parametrize("content_type", ["text/plain", "application/octet-stream", "application/json"])
async def test_oversized_body_is_refused_before_the_signature_read(
    http: AsyncClient, content_type: str
) -> None:
    resp = await http.post(
        INTERACTIONS_PATH,
        content=b"x" * (MAX_BODY_BYTES + 1),
        headers={"Content-Type": content_type},
    )

    assert resp.status_code == 413
    assert resp.json() == {"detail": "Interaction body too large"}


@pytest.mark.asyncio
async def test_oversized_body_without_a_content_length_is_refused(http: AsyncClient) -> None:
    async def chunks():
        for _ in range(4):
            yield b"x" * MAX_BODY_BYTES

    resp = await http.post(INTERACTIONS_PATH, content=chunks(), headers={"Content-Type": "text/plain"})

    assert resp.status_code == 413


@pytest.mark.asyncio
async def test_a_signed_interaction_within_the_cap_still_answers(http: AsyncClient) -> None:
    body = json.dumps(PING).encode()

    resp = await http.post(INTERACTIONS_PATH, content=body, headers=signed_headers(body))

    assert resp.status_code == 200
    assert resp.json() == {"type": 1}


@pytest.mark.asyncio
async def test_a_small_unsigned_body_is_still_a_401(http: AsyncClient) -> None:
    resp = await http.post(INTERACTIONS_PATH, content=b"{}", headers={"Content-Type": "text/plain"})

    assert resp.status_code == 401

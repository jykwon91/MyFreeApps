"""MJH's per-client limits give one IPv6 /64 one budget, so rotating addresses gets nothing."""
from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException, Request
from platform_shared.testing.client_network_assertions import assert_one_budget_per_ipv6_64

from app.api import admin_invites
from app.services.platform.invite_service import InviteNotFoundError


@pytest.fixture(autouse=True)
def _fresh_invite_limiter() -> Iterator[None]:
    admin_invites._INVITE_INFO_LIMITER.reset()
    yield
    admin_invites._INVITE_INFO_LIMITER.reset()


async def _probe_invite(request: Request) -> None:
    """One invite-preview request for an unknown token: 404 under the limit, 429 over it."""
    try:
        await admin_invites.get_invite_info("probe-token", request)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise


async def test_invite_preview_is_one_budget_per_64() -> None:
    with patch.object(
        admin_invites.invite_service, "get_invite_info", new=AsyncMock(side_effect=InviteNotFoundError("nope")),
    ):
        await assert_one_budget_per_ipv6_64(
            _probe_invite, admin_invites._INVITE_INFO_LIMITER._config.max_attempts,
        )

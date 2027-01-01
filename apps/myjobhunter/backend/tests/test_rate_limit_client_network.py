"""MJH's per-client limits give one IPv6 /64 one budget, and its /48 one shared budget."""
from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException, Request
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)

from app.api import admin_invites
from app.core import rate_limit
from app.core.rate_limit import login_limiter, totp_limiter
from app.services.platform.invite_service import InviteNotFoundError


@pytest.fixture(autouse=True)
def _unknown_invites() -> Iterator[None]:
    admin_invites._INVITE_INFO_LIMITER.reset()
    with patch.object(
        admin_invites.invite_service, "get_invite_info", new=AsyncMock(side_effect=InviteNotFoundError("nope")),
    ):
        yield
    admin_invites._INVITE_INFO_LIMITER.reset()


async def _probe_invite(request: Request) -> None:
    """One invite-preview request for an unknown token: 404 under the limit, 429 over it."""
    try:
        await admin_invites.check_invite_info_limit(request)
        await admin_invites.get_invite_info("probe-token")
    except HTTPException as exc:
        if exc.status_code != 404:
            raise


async def test_invite_preview_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(_probe_invite, admin_invites._INVITE_INFO_LIMITER.max_attempts)


async def test_invite_preview_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(_probe_invite, admin_invites._INVITE_INFO_LIMITER.wide_max_attempts)


def test_the_sign_in_and_anonymous_public_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "_INVITE_INFO_LIMITER": admin_invites._INVITE_INFO_LIMITER,
            "register_limiter": rate_limit.register_limiter,
            "password_reset_limiter": rate_limit.password_reset_limiter,
            "password_reset_submit_limiter": rate_limit.password_reset_submit_limiter,
            "health_limiter": rate_limit.health_limiter,
            "email_verify_limiter": rate_limit.email_verify_limiter,
        },
    )

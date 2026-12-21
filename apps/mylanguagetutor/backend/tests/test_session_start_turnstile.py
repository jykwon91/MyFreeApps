"""``POST /sessions`` is gated by Turnstile (start only; turns and reads are not).

The token travels in ``X-Turnstile-Token``. With ``TURNSTILE_SECRET_KEY`` empty
(dev / CI) the gate is a no-op, which the rest of the session tests rely on.
Cloudflare is mocked at ``app.core.rate_limit.verify_turnstile_token``.
"""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest

from platform_shared.services.turnstile_service import TURNSTILE_PROVIDER_UNAVAILABLE_CODE

from app.core.config import settings

_BODY = {"language_code": "es", "scenario_slug": "cafe", "level": "beginner"}
_TOKEN_HEADER = {"X-Turnstile-Token": "token-from-widget"}


@pytest.fixture()
def turnstile_on(monkeypatch: pytest.MonkeyPatch):
    """Returns the switch, so a test turns the gate on only after its user is registered
    (registration is itself Turnstile-gated)."""
    return lambda: monkeypatch.setattr(settings, "turnstile_secret_key", "test-secret")


class TestSessionStartTurnstile:
    @pytest.mark.asyncio
    async def test_dev_mode_needs_no_token(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            resp = await authed.post("/sessions", json=_BODY)
        assert resp.status_code == 201, resp.text

    @pytest.mark.asyncio
    async def test_missing_token_is_400(self, turnstile_on, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            turnstile_on()
            resp = await authed.post("/sessions", json=_BODY)
        assert resp.status_code == 400
        assert resp.json()["detail"] == "Captcha token required"

    @pytest.mark.asyncio
    async def test_empty_token_header_is_400_without_asking_cloudflare(
        self, turnstile_on, user_factory, as_user,
    ) -> None:
        user = await user_factory()
        verify = AsyncMock(return_value=(True, []))
        async with await as_user(user) as authed:
            turnstile_on()
            with patch("app.core.rate_limit.verify_turnstile_token", new=verify):
                resp = await authed.post("/sessions", json=_BODY, headers={"X-Turnstile-Token": ""})
        assert resp.status_code == 400
        assert resp.json()["detail"] == "Captcha token required"
        verify.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_valid_token_starts_the_session(self, turnstile_on, user_factory, as_user) -> None:
        user = await user_factory()
        verify = AsyncMock(return_value=(True, []))
        async with await as_user(user) as authed:
            turnstile_on()
            with patch("app.core.rate_limit.verify_turnstile_token", new=verify):
                resp = await authed.post("/sessions", json=_BODY, headers=_TOKEN_HEADER)
        assert resp.status_code == 201, resp.text
        assert verify.await_args.args[0] == "token-from-widget"
        assert verify.await_args.kwargs["secret_key"] == "test-secret"

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("codes", "status", "detail"),
        [
            (["invalid-input-response"], 400, "captcha_verification_failed"),
            (["timeout-or-duplicate"], 400, "captcha_expired_please_retry"),
            (["invalid-input-secret"], 503, "captcha_service_misconfigured"),
            ([TURNSTILE_PROVIDER_UNAVAILABLE_CODE], 503, "captcha_service_unavailable"),
        ],
    )
    async def test_rejected_token_routes_on_the_error_code(
        self, turnstile_on, user_factory, as_user, codes: list[str], status: int, detail: str,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            turnstile_on()
            with patch(
                "app.core.rate_limit.verify_turnstile_token",
                new=AsyncMock(return_value=(False, codes)),
            ):
                resp = await authed.post("/sessions", json=_BODY, headers=_TOKEN_HEADER)
            listing = await authed.get("/sessions")
        assert resp.status_code == status
        assert resp.json()["detail"] == detail
        assert listing.json()["total"] == 0

    @pytest.mark.asyncio
    async def test_other_session_routes_need_no_token(self, turnstile_on, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            turnstile_on()
            with patch(
                "app.core.rate_limit.verify_turnstile_token",
                new=AsyncMock(return_value=(True, [])),
            ):
                session_id = (await authed.post("/sessions", json=_BODY, headers=_TOKEN_HEADER)).json()["id"]
            assert (await authed.get("/sessions")).status_code == 200
            assert (await authed.post(f"/sessions/{session_id}/end")).status_code == 200
            assert (await authed.delete(f"/sessions/{session_id}")).status_code == 204

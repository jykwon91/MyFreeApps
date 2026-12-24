"""MBK's per-client limits give one IPv6 /64 one budget, and its /48 one shared budget."""
from __future__ import annotations

import datetime as _dt
from collections.abc import Awaitable, Callable, Iterator
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import BackgroundTasks, HTTPException, Request
from platform_shared.core import limit_refusal_log
from platform_shared.core.limit_refusal_log_constants import LIMIT_REFUSAL_LOG_INTERVAL_SECONDS
from platform_shared.core.rate_limit import ClientNetworkLimiter
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)
from platform_shared.testing.client_request import client_request

from app.api import plaid, public_inquiries, rent_reminders, sms_consents
from app.api.public_inquiries import public_inquiry_limiter
from app.core import rate_limit
from app.core.config import settings
from app.core.rate_limit import (
    admin_db_key_failure_limiter,
    check_password_reset_rate_limit,
    check_register_rate_limit,
    check_welcome_manual_unlock_not_blocked,
    login_limiter,
    password_reset_limiter,
    record_failed_welcome_manual_unlock,
    register_limiter,
    sms_signup_limiter,
    sms_signup_link_check_limiter,
    totp_limiter,
    welcome_manual_unlock_limiter,
)
from app.schemas.inquiries.public_inquiry_request import PublicInquiryRequest
from app.services.inquiries import public_inquiry_service
from app.services.inquiries.public_inquiry_service import (
    PublicInquiryOutcome,
    PublicInquiryResult,
)
from app.services.plaid.plaid_webhook_verification_error import PlaidWebhookVerificationError
from tests.utc_today import utc_today

_LIMITERS = (
    register_limiter,
    password_reset_limiter,
    welcome_manual_unlock_limiter,
    public_inquiry_limiter,
    sms_signup_link_check_limiter,
    plaid._webhook_limiter,
    rent_reminders._webhook_limiter,
    rent_reminders._inbound_limiter,
)


@pytest.fixture(autouse=True)
def _fresh_limiters(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(settings, "turnstile_secret_key", "")
    for limiter in _LIMITERS:
        limiter.reset()
    yield
    for limiter in _LIMITERS:
        limiter.reset()


async def _wrong_pin(request: Request) -> None:
    """What the unlock route does for a wrong PIN."""
    await check_welcome_manual_unlock_not_blocked(request)
    record_failed_welcome_manual_unlock(request)


async def _empty_body() -> dict[str, object]:
    return {"type": "http.request", "body": b"", "more_body": False}


async def _unsigned_probe(
    check: Callable[[Request], Awaitable[None]], route: Callable[[Request], Awaitable[object]], request: Request,
) -> None:
    """One webhook request with no signature: its limit dependency, then the route.

    Refused 401/403 under the limit, 429 over it.
    """
    try:
        await check(request)
        await route(Request(request.scope, _empty_body))
    except HTTPException as exc:
        if exc.status_code == 429:
            raise


async def _plaid_webhook(request: Request) -> None:
    with patch.object(
        plaid.plaid_webhook_verifier, "verify", new=AsyncMock(side_effect=PlaidWebhookVerificationError("bad")),
    ):
        await _unsigned_probe(
            plaid.check_webhook_limit, lambda req: plaid.plaid_webhook(req, BackgroundTasks(), None), request,
        )


async def _twilio_status_webhook(request: Request) -> None:
    await _unsigned_probe(rent_reminders.check_webhook_limit, rent_reminders.sms_webhook, request)


async def _twilio_inbound(request: Request) -> None:
    await _unsigned_probe(rent_reminders.check_inbound_limit, rent_reminders.sms_inbound, request)


def _inquiry() -> PublicInquiryRequest:
    today = utc_today()
    return PublicInquiryRequest(
        listing_slug="abc-123",
        name="Alice",
        email="alice@example.com",
        phone="555-123-4567",
        today=today,
        move_in_date=today + _dt.timedelta(days=30),
        move_out_date=today + _dt.timedelta(days=210),
        occupant_count=1,
        has_pets=False,
        vehicle_count=1,
        current_city="Austin",
        current_country="US",
        current_region="TX",
        employment_status="employed",
        why_this_room="Travel-nurse contract at the medical center, need a quiet room.",
        form_loaded_at=int(_dt.datetime.now().timestamp() * 1000) - 60_000,
        website="",
        turnstile_token="",
    )


@pytest.fixture
def _accepted_inquiries(monkeypatch: pytest.MonkeyPatch) -> None:
    accepted = PublicInquiryResult(outcome=PublicInquiryOutcome.SUCCESS)
    monkeypatch.setattr(
        public_inquiry_service, "submit_public_inquiry", AsyncMock(return_value=accepted),
    )


async def _submit_inquiry(request: Request) -> None:
    """One public inquiry submission through the route."""
    await public_inquiries.check_public_inquiry_limit(request)
    await public_inquiries.submit_public_inquiry(_inquiry(), request, BackgroundTasks())


async def test_registration_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_register_rate_limit, register_limiter.max_attempts)


async def test_registration_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(check_register_rate_limit, register_limiter.wide_max_attempts)


async def test_password_reset_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(
        check_password_reset_rate_limit, password_reset_limiter.max_attempts,
    )


async def test_password_reset_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(
        check_password_reset_rate_limit, password_reset_limiter.wide_max_attempts,
    )


async def test_wrong_guide_pins_are_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(_wrong_pin, welcome_manual_unlock_limiter.max_attempts)


async def test_wrong_guide_pins_are_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(_wrong_pin, welcome_manual_unlock_limiter.wide_max_attempts)


@pytest.mark.usefixtures("_accepted_inquiries")
async def test_public_inquiries_are_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(_submit_inquiry, public_inquiry_limiter.max_attempts)


@pytest.mark.usefixtures("_accepted_inquiries")
async def test_public_inquiries_are_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(_submit_inquiry, public_inquiry_limiter.wide_max_attempts)


async def test_signup_link_checks_are_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(
        sms_consents._check_sms_signup_link_rate_limit, sms_signup_link_check_limiter.max_attempts,
    )


async def test_signup_link_checks_are_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(
        sms_consents._check_sms_signup_link_rate_limit, sms_signup_link_check_limiter.wide_max_attempts,
    )


@pytest.mark.parametrize(
    "limited",
    [
        pytest.param((plaid._webhook_limiter, _plaid_webhook), id="plaid-webhook"),
        pytest.param((rent_reminders._webhook_limiter, _twilio_status_webhook), id="twilio-status-webhook"),
        pytest.param((rent_reminders._inbound_limiter, _twilio_inbound), id="twilio-inbound-webhook"),
    ],
)
class TestProviderWebhooks:
    """The provider webhooks answer anyone, so each is one budget per /64 and one shared budget per /48."""

    async def test_one_budget_per_64(self, limited: tuple[ClientNetworkLimiter, Callable[[Request], Awaitable[None]]]) -> None:
        limiter, charge = limited
        await assert_one_budget_per_ipv6_64(charge, limiter.max_attempts)

    async def test_one_shared_budget_per_48(self, limited: tuple[ClientNetworkLimiter, Callable[[Request], Awaitable[None]]]) -> None:
        limiter, charge = limited
        await assert_one_budget_per_ipv6_48(charge, limiter.wide_max_attempts)


_WEBHOOK_ROUTES = [
    pytest.param(plaid._webhook_limiter, _plaid_webhook, "Plaid webhook", id="plaid-webhook"),
    pytest.param(rent_reminders._webhook_limiter, _twilio_status_webhook, "Twilio status webhook", id="twilio-status"),
    pytest.param(rent_reminders._inbound_limiter, _twilio_inbound, "Twilio inbound webhook", id="twilio-inbound"),
]


@pytest.fixture
def _refusal_logs(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[float]]:
    """A clock the test moves (``[now]``), and no refusal remembered from another test."""
    now = [1000.0]
    monkeypatch.setattr(limit_refusal_log.refusal_log, "clock", lambda: now[0])
    limit_refusal_log.reset_refusal_logs()
    yield now
    limit_refusal_log.reset_refusal_logs()


def _refusal_lines(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.name == "platform_shared.core.limit_refusal_log"]


async def _refuse(charge: Callable[[Request], Awaitable[None]], request: Request, times: int) -> None:
    for _ in range(times):
        with pytest.raises(HTTPException) as refused:
            await charge(request)
        assert refused.value.status_code == 429


@pytest.mark.usefixtures("_refusal_logs")
@pytest.mark.parametrize(("limiter", "charge", "route"), _WEBHOOK_ROUTES)
async def test_a_refused_provider_webhook_is_logged_with_its_route(
    limiter: ClientNetworkLimiter,
    charge: Callable[[Request], Awaitable[None]],
    route: str,
    caplog: pytest.LogCaptureFixture,
) -> None:
    request = client_request(forwarded_for="2001:db8:1:2::1")
    for _ in range(limiter.max_attempts):
        await charge(request)

    with caplog.at_level("WARNING", logger="platform_shared.core.limit_refusal_log"):
        await _refuse(charge, request, 1)

    assert _refusal_lines(caplog) == [
        f"{route} refused by its rate limit (/64 budget full): network=2001:db8:1:2::/64; 0 more refused since the last line",
    ]


async def test_a_flood_of_refusals_logs_one_line_then_a_summary_after_the_interval(
    _refusal_logs: list[float], caplog: pytest.LogCaptureFixture,
) -> None:
    limiter = plaid._webhook_limiter
    request = client_request(forwarded_for="2001:db8:1:2::1")
    for _ in range(limiter.max_attempts):
        await _plaid_webhook(request)

    with caplog.at_level("WARNING", logger="platform_shared.core.limit_refusal_log"):
        await _refuse(_plaid_webhook, request, 1000)
        assert len(_refusal_lines(caplog)) == 1

        _refusal_logs[0] += LIMIT_REFUSAL_LOG_INTERVAL_SECONDS - 1
        await _refuse(_plaid_webhook, request, 1)
        assert len(_refusal_lines(caplog)) == 1

        _refusal_logs[0] += 1
        await _refuse(_plaid_webhook, request, 1)

    lines = _refusal_lines(caplog)
    assert len(lines) == 2
    assert lines[1].endswith("; 1000 more refused since the last line")


async def test_each_route_and_budget_logs_its_own_first_refusal(
    _refusal_logs: list[float], caplog: pytest.LogCaptureFixture,
) -> None:
    request = client_request(forwarded_for="2001:db8:1:2::1")
    for _ in range(plaid._webhook_limiter.max_attempts):
        await _plaid_webhook(request)
    for _ in range(rent_reminders._inbound_limiter.max_attempts):
        await _twilio_inbound(request)

    with caplog.at_level("WARNING", logger="platform_shared.core.limit_refusal_log"):
        await _refuse(_plaid_webhook, request, 3)
        await _refuse(_twilio_inbound, request, 3)

    assert [line.split(" refused")[0] for line in _refusal_lines(caplog)] == ["Plaid webhook", "Twilio inbound webhook"]


def test_the_sign_in_and_anonymous_public_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "register_limiter": register_limiter,
            "password_reset_limiter": password_reset_limiter,
            "password_reset_submit_limiter": rate_limit.password_reset_submit_limiter,
            "health_limiter": rate_limit.health_limiter,
            "admin_db_key_failure_limiter": admin_db_key_failure_limiter,
            "welcome_manual_unlock_limiter": welcome_manual_unlock_limiter,
            "public_inquiry_limiter": public_inquiry_limiter,
            "sms_signup_limiter": sms_signup_limiter,
            "sms_signup_link_check_limiter": sms_signup_link_check_limiter,
            "plaid._webhook_limiter": plaid._webhook_limiter,
            "rent_reminders._webhook_limiter": rent_reminders._webhook_limiter,
            "rent_reminders._inbound_limiter": rent_reminders._inbound_limiter,
            "email_verify_limiter": rate_limit.email_verify_limiter,
            "invite_info_limiter": rate_limit.invite_info_limiter,
            "welcome_manual_gate_limiter": rate_limit.welcome_manual_gate_limiter,
            "public_listing_limiter": rate_limit.public_listing_limiter,
            "calendar_feed_limiter": rate_limit.calendar_feed_limiter,
            "gmail_callback_limiter": rate_limit.gmail_callback_limiter,
        },
    )

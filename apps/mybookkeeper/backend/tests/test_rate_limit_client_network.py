"""MBK's per-client limits give one IPv6 /64 one budget, and its /48 one shared budget."""
from __future__ import annotations

import datetime as _dt
from collections.abc import Iterator
from unittest.mock import AsyncMock

import pytest
from fastapi import BackgroundTasks, Request
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)

from app.api import public_inquiries
from app.api.public_inquiries import public_inquiry_limiter
from app.core.config import settings
from app.core.rate_limit import (
    check_password_reset_rate_limit,
    check_register_rate_limit,
    admin_db_key_failure_limiter,
    check_welcome_manual_unlock_not_blocked,
    login_limiter,
    password_reset_limiter,
    record_failed_welcome_manual_unlock,
    register_limiter,
    sms_signup_limiter,
    totp_limiter,
    welcome_manual_unlock_limiter,
)
from app.schemas.inquiries.public_inquiry_request import PublicInquiryRequest
from app.services.inquiries import public_inquiry_service
from app.services.inquiries.public_inquiry_service import (
    PublicInquiryOutcome,
    PublicInquiryResult,
)
from tests.utc_today import utc_today

_LIMITERS = (
    register_limiter,
    password_reset_limiter,
    welcome_manual_unlock_limiter,
    public_inquiry_limiter,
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


def test_the_sign_in_and_anonymous_public_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "register_limiter": register_limiter,
            "password_reset_limiter": password_reset_limiter,
            "admin_db_key_failure_limiter": admin_db_key_failure_limiter,
            "welcome_manual_unlock_limiter": welcome_manual_unlock_limiter,
            "public_inquiry_limiter": public_inquiry_limiter,
            "sms_signup_limiter": sms_signup_limiter,
        },
    )

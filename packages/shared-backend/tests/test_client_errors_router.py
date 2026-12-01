"""``POST /errors``: who may send, what is refused, what is kept and for how long."""
from __future__ import annotations

import json
import logging
import uuid
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy import text

from platform_shared.api import client_errors_router
from platform_shared.api.client_errors_router import CLIENT_ERRORS_PATH
from platform_shared.core.api_worker_constants import API_UVICORN_WORKERS
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
    CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR,
    CLIENT_ERROR_LOGGER_NAME,
    CLIENT_ERROR_MESSAGE_MAX_LENGTH,
    CLIENT_ERROR_PRUNE_BATCH_SIZE,
    CLIENT_ERROR_RETENTION_DAYS,
    CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR,
    CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR,
    CLIENT_ERROR_STACK_MAX_LENGTH,
    CLIENT_ERROR_USER_MAX_PER_HOUR,
)
from platform_shared.core.client_error_cap import ClientErrorCap
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.core.client_error_sender_limit import ClientErrorSenderLimit
from platform_shared.core.scrub_client_error_text import REDACTED
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.repositories import client_error_report_repo
from platform_shared.services import client_error_report_service
from platform_shared.services.client_error_report_service import (
    build_client_error_prune_hook,
    prune_expired_client_errors,
)
from platform_shared.testing.client_network_assertions import assert_client_network_limiters
from platform_shared.testing.client_request import client_request
from tests.client_errors_stack import ALLOWED_ORIGIN, USER_HEADER, ClientErrorsStack, StackBase, report_body, sqlite_engine

_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl"
_SERVICE_LOGGER = client_error_report_service.__name__
_ROUTER_LOGGER = client_errors_router.__name__


def _ip(address: str) -> dict[str, str]:
    return {"X-Forwarded-For": address}


def _user(user_id: uuid.UUID | None = None) -> dict[str, str]:
    return {USER_HEADER: str(user_id or uuid.uuid4())}


def _stored_at(report: ClientErrorReportMixin) -> datetime:
    """``created_at`` with its zone: SQLite hands it back naive."""
    return report.created_at.replace(tzinfo=timezone.utc)


def _expired(now: datetime, minutes: int = 0) -> datetime:
    return now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS, hours=1, minutes=minutes)


async def _fill_hourly_cap(stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, *, signed_in: bool) -> None:
    """Make the signed-in or signed-out hourly cap one report, and store one five minutes ago."""
    cap = "CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR" if signed_in else "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR"
    monkeypatch.setattr(client_error_report_service, cap, 1)
    await stack.add_report(
        created_at=datetime.now(timezone.utc) - timedelta(minutes=5), user_id=uuid.uuid4() if signed_in else None,
    )


@pytest.mark.anyio
async def test_a_signed_out_report_is_kept_without_a_user(stack: ClientErrorsStack) -> None:
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())

    assert response.status_code == 204
    [kept] = await stack.reports()
    assert kept.user_id is None
    assert (kept.platform, kept.kind, kept.error_code, kept.screen) == ("android", "handled", "300030", "/register")
    assert kept.tags == {"provider": "turnstile", "os_version": "15"}
    assert kept.app_version == "1.4.2"
    assert kept.created_at is not None


@pytest.mark.anyio
async def test_a_signed_in_report_names_the_user(stack: ClientErrorsStack) -> None:
    user_id = uuid.uuid4()
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user(user_id))

    assert response.status_code == 204
    [kept] = await stack.reports()
    assert kept.user_id == user_id


@pytest.mark.anyio
async def test_a_fatal_error_keeps_when_it_happened(stack: ClientErrorsStack) -> None:
    happened = datetime(2026, 11, 1, 8, 30, tzinfo=timezone.utc)
    body = report_body(kind="fatal", error_code=None, occurred_at=happened.isoformat(), stack="Error: boom\n at x")

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204
    [kept] = await stack.reports()
    assert kept.kind == "fatal"
    assert kept.occurred_at is not None
    assert kept.occurred_at.replace(tzinfo=timezone.utc) == happened
    assert kept.stack == "Error: boom\n at x"


@pytest.mark.anyio
async def test_only_the_message_and_platform_and_kind_are_required(stack: ClientErrorsStack) -> None:
    body = {"platform": "web", "kind": "uncaught", "message": "TypeError: x is undefined"}

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204


@pytest.mark.anyio
@pytest.mark.parametrize("screen", ["/", "/invite/:token", "/recipes/[id]", "/docs/*"])
async def test_a_route_pattern_is_a_screen(stack: ClientErrorsStack, screen: str) -> None:
    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(screen=screen))).status_code == 204


@pytest.mark.anyio
@pytest.mark.parametrize(
    "overrides",
    [
        {"platform": "windows"},
        {"kind": "warning"},
        {"message": ""},
        {"message": "x" * (CLIENT_ERROR_MESSAGE_MAX_LENGTH + 1)},
        {"stack": "x" * (CLIENT_ERROR_STACK_MAX_LENGTH + 1)},
        {"screen": "/" + "x" * 200},
        {"screen": "/reset?email=bob@example.org"},
        {"screen": "/reset#token"},
        {"screen": "register"},
        {"screen": "/a b"},
        {"screen": "/(tabs)/home"},
        {"app_version": "1.0 beta"},
        {"app_version": "1" * 33},
        {"error_code": "has spaces"},
        {"error_code": "x" * 65},
        {"tags": {"email": "someone@example.com"}},
        {"tags": {"provider": "x" * 101}},
        {"tags": {"provider": ""}},
        {"occurred_at": "2026-11-01T08:30:00"},
        {"user_id": str(uuid.uuid4())},
    ],
    ids=lambda overrides: f"{next(iter(overrides))}={str(next(iter(overrides.values())))[:16]}",
)
async def test_a_report_outside_the_schema_is_refused_and_not_kept(
    stack: ClientErrorsStack, overrides: dict[str, Any],
) -> None:
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(**overrides))

    assert response.status_code == 422
    assert await stack.reports() == []


@pytest.mark.anyio
@pytest.mark.parametrize(
    "content_type",
    [None, "text/plain", "text/plain;charset=UTF-8", "application/x-www-form-urlencoded", "multipart/form-data"],
)
async def test_a_body_a_page_can_send_without_a_preflight_is_refused(
    stack: ClientErrorsStack, content_type: str | None,
) -> None:
    """A page on any site can post these with no CORS preflight; only JSON makes the browser ask first."""
    headers = {} if content_type is None else {"Content-Type": content_type}
    response = await stack.client.post(CLIENT_ERRORS_PATH, content=json.dumps(report_body()), headers=headers)

    assert response.status_code == 415
    assert await stack.reports() == []


@pytest.mark.anyio
async def test_a_body_with_no_content_type_is_refused_even_where_fastapi_would_read_it_as_json() -> None:
    """The route doesn't lean on FastAPI's ``strict_content_type`` default; ``platform_shared`` allows a FastAPI without it."""
    lenient = ClientErrorsStack(sqlite_engine(), strict_content_type=False)
    async with lenient.engine.begin() as conn:
        await conn.run_sync(StackBase.metadata.create_all)
    try:
        response = await lenient.client.post(CLIENT_ERRORS_PATH, content=json.dumps(report_body()))

        assert response.status_code == 415
        assert await lenient.reports() == []
    finally:
        await lenient.close()


@pytest.mark.anyio
@pytest.mark.parametrize("content_type", ["application/json", "application/json; charset=utf-8"])
async def test_a_json_body_is_kept(stack: ClientErrorsStack, content_type: str) -> None:
    response = await stack.client.post(
        CLIENT_ERRORS_PATH, content=json.dumps(report_body()), headers={"Content-Type": content_type},
    )

    assert response.status_code == 204
    assert len(await stack.reports()) == 1


@pytest.mark.anyio
@pytest.mark.parametrize("origin", ["https://elsewhere.example", "http://app.example.org", "null"])
async def test_a_report_from_another_sites_page_is_refused(stack: ClientErrorsStack, origin: str) -> None:
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers={"Origin": origin})

    assert response.status_code == 403
    assert await stack.reports() == []


@pytest.mark.anyio
async def test_a_report_from_the_apps_own_website_is_kept(stack: ClientErrorsStack) -> None:
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers={"Origin": ALLOWED_ORIGIN})

    assert response.status_code == 204
    assert len(await stack.reports()) == 1


@pytest.mark.anyio
async def test_a_report_with_no_origin_as_a_phone_sends_is_kept(stack: ClientErrorsStack) -> None:
    """React Native's fetch sends no ``Origin``."""
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())

    assert "origin" not in response.request.headers
    assert response.status_code == 204
    assert len(await stack.reports()) == 1


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("headers", "refused_with"),
    [
        ({"Content-Type": "text/plain"}, 415),
        ({"Content-Type": "application/json", "Origin": "https://elsewhere.example"}, 403),
    ],
    ids=["not json", "another site"],
)
async def test_a_refused_request_never_looks_up_who_is_signed_in(
    stack: ClientErrorsStack, headers: dict[str, str], refused_with: int,
) -> None:
    """The sign-in lookup holds a database connection; a refused request must not cost one."""
    refused = await stack.client.post(
        CLIENT_ERRORS_PATH, content=json.dumps(report_body()), headers={**headers, **_user()},
    )
    assert refused.status_code == refused_with
    assert stack.sign_in_lookups == 0

    kept = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user())
    assert kept.status_code == 204
    assert stack.sign_in_lookups == 1


@pytest.mark.anyio
async def test_a_refused_origin_does_not_spend_the_senders_limit(stack: ClientErrorsStack) -> None:
    for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
        await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers={"Origin": "https://elsewhere.example"})

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204


@pytest.mark.anyio
async def test_emails_and_tokens_are_scrubbed_before_they_are_kept(stack: ClientErrorsStack) -> None:
    body = report_body(
        message="Sign-up failed for jane.doe@example.com",
        stack=f"Error: 401\n Authorization: Bearer {_JWT}\n at /auth?token=abc123secret",
        error_code="sk-abcdefghijklmnop1234",
        tags={"operation": "refresh for amy@example.net"},
    )

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204
    [kept] = await stack.reports()
    assert kept.message == "Sign-up failed for ***@example.com"
    assert kept.stack is not None
    assert _JWT not in kept.stack and "abc123secret" not in kept.stack
    assert REDACTED in kept.stack
    assert kept.error_code == REDACTED
    assert kept.tags == {"operation": "refresh for ***@example.net"}


@pytest.mark.anyio
async def test_a_message_of_wide_characters_is_cut_to_its_byte_cap(stack: ClientErrorsStack) -> None:
    body = report_body(message="é" * CLIENT_ERROR_MESSAGE_MAX_LENGTH, stack="字" * CLIENT_ERROR_STACK_MAX_LENGTH)

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204
    [kept] = await stack.reports()
    assert kept.message == "é" * (CLIENT_ERROR_MESSAGE_MAX_LENGTH // 2)
    assert kept.stack is not None
    assert len(kept.stack.encode()) <= CLIENT_ERROR_STACK_MAX_LENGTH


@pytest.mark.anyio
async def test_each_report_is_logged_at_info_with_ids_only(
    stack: ClientErrorsStack, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG, logger=CLIENT_ERROR_LOGGER_NAME)
    user_id = uuid.uuid4()
    body = report_body(message="Failed for jane.doe@example.com secret-words", tags={"operation": "tag-words"})

    await stack.client.post(CLIENT_ERRORS_PATH, json=body, headers=_user(user_id))

    [record] = [r for r in caplog.records if r.name == CLIENT_ERROR_LOGGER_NAME]
    [kept] = await stack.reports()
    assert record.levelno == logging.INFO
    text = record.getMessage()
    assert f"id={kept.id}" in text and f"user_id={user_id}" in text
    assert "platform=android" in text and "kind=handled" in text and "error_code=300030" in text
    for left_out in ("example.com", "secret-words", "tag-words", "/register", "1.4.2"):
        assert left_out not in text


@pytest.mark.anyio
async def test_signed_out_reports_are_limited_per_client_ip(stack: ClientErrorsStack) -> None:
    for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("203.0.113.7"))).status_code == 204

    refused = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("203.0.113.7"))
    other_ip = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("198.51.100.9"))

    assert refused.status_code == 429
    assert other_ip.status_code == 204
    assert len(await stack.reports()) == CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR + 1


@pytest.mark.anyio
async def test_signed_out_ipv6_reports_share_one_limit_per_64(stack: ClientErrorsStack) -> None:
    for host in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
        address = f"2001:db8:1:2::{host + 1:x}"
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip(address))).status_code == 204

    same_64 = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("2001:db8:1:2:ffff::1"))
    other_64 = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("2001:db8:1:3::1"))

    assert same_64.status_code == 429
    assert other_64.status_code == 204


@pytest.mark.anyio
async def test_signed_out_ipv6_reports_share_one_budget_per_48(stack: ClientErrorsStack) -> None:
    """A /48 holds 65,536 /64s, so rotating /64s inside it gets no fresh budget."""
    full_64s = CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR // CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR
    for subnet in range(full_64s):
        for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
            sent = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip(f"2001:db8:a:{subnet:x}::1"))
            assert sent.status_code == 204

    fresh_64_same_48 = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("2001:db8:a:ffff::1"))
    other_48 = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("2001:db8:b::1"))

    assert fresh_64_same_48.status_code == 429
    assert other_48.status_code == 204
    assert len(await stack.reports()) == CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR + 1


@pytest.mark.anyio
async def test_neighbouring_ipv4_addresses_keep_their_own_signed_out_limits(stack: ClientErrorsStack) -> None:
    """IPv4 has no /48: more addresses than one /48's share of /64s each use their whole limit."""
    addresses = CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR // CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR + 1
    for host in range(1, addresses + 1):
        for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
            sent = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip(f"203.0.113.{host}"))
            assert sent.status_code == 204
        refused = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip(f"203.0.113.{host}"))
        assert refused.status_code == 429


def test_the_signed_out_limit_also_caps_the_ipv6_48() -> None:
    assert_client_network_limiters({"anonymous": ClientErrorLimits().anonymous})


def test_one_48_cannot_fill_the_signed_out_cap_alone() -> None:
    """Buckets are per uvicorn worker, so a /48 can send the wide budget once per worker."""
    assert ClientErrorLimits().anonymous.wide_max_attempts == CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR
    assert API_UVICORN_WORKERS * CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR < CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR


@pytest.mark.anyio
async def test_signed_in_reports_are_limited_per_user_not_per_ip(stack: ClientErrorsStack) -> None:
    shared_ip = "203.0.113.7"
    user = {**_user(), **_ip(shared_ip)}
    for _ in range(CLIENT_ERROR_USER_MAX_PER_HOUR):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=user)).status_code == 204

    refused = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=user)
    # Another user on the same carrier IP, and a signed-out phone there, have their own buckets.
    other_user = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers={**_user(), **_ip(shared_ip)})
    signed_out = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip(shared_ip))

    assert refused.status_code == 429
    assert other_user.status_code == 204
    assert signed_out.status_code == 204


@pytest.mark.anyio
async def test_the_signed_out_hourly_cap_refuses_every_signed_out_sender(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR", 3)
    for host in range(3):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip(f"203.0.113.{host}"))).status_code == 204

    fresh_ip = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("198.51.100.9"))
    signed_in = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user())

    assert fresh_ip.status_code == 429
    assert signed_in.status_code == 204
    assert len(await stack.reports()) == 4


@pytest.mark.anyio
async def test_the_signed_out_cap_counts_only_the_last_hour(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR", 2)
    now = datetime.now(timezone.utc)
    for _ in range(2):
        await stack.add_report(created_at=now - timedelta(minutes=61))

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204


@pytest.mark.anyio
async def test_the_signed_in_hourly_cap_refuses_every_signed_in_sender(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR", 2)
    for _ in range(2):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user())).status_code == 204

    another_user = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user())
    signed_out = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())

    assert another_user.status_code == 429
    assert signed_out.status_code == 204


@pytest.mark.anyio
async def test_at_the_ceiling_a_signed_out_report_replaces_the_oldest_signed_out_one(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 3)
    now = datetime.now(timezone.utc)
    member = uuid.uuid4()
    # Signed in and older than every signed-out report, so first in line if eviction ignored who sent it.
    signed_in_at = [now - timedelta(days=10), now - timedelta(days=9)]
    await stack.add_reports(signed_in_at, user_id=member)
    await stack.add_reports([now - timedelta(days=day) for day in (3, 2, 1)])

    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())

    assert response.status_code == 204
    kept = await stack.reports()
    signed_out = [report for report in kept if report.user_id is None]
    assert [_stored_at(report) for report in signed_out[:2]] == [now - timedelta(days=2), now - timedelta(days=1)]
    assert [report.message for report in signed_out] == ["old", "old", "Turnstile error 300030"]
    assert [_stored_at(report) for report in kept if report.user_id == member] == signed_in_at


@pytest.mark.anyio
async def test_signed_in_reports_do_not_count_toward_the_signed_out_ceiling(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 2)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(days=day) for day in range(1, 6)], user_id=uuid.uuid4())
    await stack.add_report(created_at=now - timedelta(days=1))

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204

    assert len(await stack.reports()) == 7


@pytest.mark.anyio
async def test_a_signed_in_report_at_the_signed_out_ceiling_evicts_nothing(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 2)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(days=2), now - timedelta(days=1)])

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user())).status_code == 204

    assert len([report for report in await stack.reports() if report.user_id is None]) == 2


@pytest.mark.anyio
async def test_past_the_ceiling_one_report_brings_the_signed_out_rows_back_to_it(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Two workers storing at once can each pass the count and overshoot by a row.
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 3)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(days=day) for day in range(6, 0, -1)])

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204

    kept = await stack.reports()
    assert [_stored_at(report) for report in kept[:2]] == [now - timedelta(days=2), now - timedelta(days=1)]
    assert len(kept) == 3


@pytest.mark.anyio
async def test_one_report_evicts_at_most_one_batch(stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 1)
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_PRUNE_BATCH_SIZE", 2)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(days=day) for day in range(5, 0, -1)])

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204

    kept = await stack.reports()
    assert [_stored_at(report) for report in kept[:3]] == [now - timedelta(days=day) for day in (3, 2, 1)]
    assert len(kept) == 4


@pytest.mark.anyio
async def test_a_report_an_hourly_cap_refuses_at_the_ceiling_evicts_nothing(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 2)
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR", 1)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(days=1), now - timedelta(minutes=5)])

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 429

    assert len(await stack.reports()) == 2


@pytest.mark.anyio
async def test_a_cycling_signed_out_buffer_logs_one_warning_per_window(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING, logger=_SERVICE_LOGGER)
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 1)
    await stack.add_report(created_at=datetime.now(timezone.utc) - timedelta(days=1))
    for host in range(3):
        body = report_body(message=f"flood text {host}")
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body, headers=_ip(f"203.0.113.{host}"))).status_code == 204

    [warning] = [r for r in caplog.records if r.name == _SERVICE_LOGGER and r.levelno == logging.WARNING]
    assert "signed_out_rows" in warning.getMessage()
    assert "flood" not in warning.getMessage()

    stack.limits.reset()
    after_reset = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("198.51.100.9"))

    assert after_reset.status_code == 204
    warnings = [r for r in caplog.records if r.name == _SERVICE_LOGGER and r.levelno == logging.WARNING]
    assert len(warnings) == 2
    assert "signed_out_rows" in warnings[1].getMessage()


@pytest.mark.anyio
@pytest.mark.parametrize("signed_in", [False, True])
async def test_a_report_the_cap_refuses_does_not_spend_its_senders_limit(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, signed_in: bool,
) -> None:
    user_id = uuid.uuid4() if signed_in else None
    sender = {**_ip("203.0.113.7"), **(_user(user_id) if user_id else {})}
    own_limit = CLIENT_ERROR_USER_MAX_PER_HOUR if signed_in else CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR
    await _fill_hourly_cap(stack, monkeypatch, signed_in=signed_in)
    for _ in range(own_limit + 5):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 429

    request = client_request(forwarded_for="203.0.113.7")
    for _ in range(own_limit):
        stack.limits.charge_sender(user_id, request)
    with pytest.raises(HTTPException):
        stack.limits.charge_sender(user_id, request)


@pytest.mark.anyio
@pytest.mark.parametrize("signed_in", [False, True])
async def test_a_flood_at_a_full_hourly_cap_does_no_database_work(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, signed_in: bool,
) -> None:
    """Refused reports spend no sender's limit, so only this worker remembering the full cap keeps them off the pool."""
    sender = {**_ip("203.0.113.7"), **(_user() if signed_in else {})}
    await _fill_hourly_cap(stack, monkeypatch, signed_in=signed_in)
    # The table says the cap is full.
    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 429

    with stack.database_work() as work:
        for _ in range(CLIENT_ERROR_USER_MAX_PER_HOUR + 5):
            assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 429

    assert work == []


@pytest.mark.anyio
@pytest.mark.parametrize("full_signed_in", [False, True])
async def test_a_full_hourly_cap_refuses_only_its_own_kind_of_report(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, full_signed_in: bool,
) -> None:
    await _fill_hourly_cap(stack, monkeypatch, signed_in=full_signed_in)
    full = _user() if full_signed_in else _ip("203.0.113.7")
    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=full)).status_code == 429

    other = _ip("198.51.100.9") if full_signed_in else _user()
    with stack.database_work() as work:
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=other)).status_code == 204

    assert work
    assert len(await stack.reports()) == 2


@pytest.mark.anyio
@pytest.mark.parametrize("signed_in", [False, True])
async def test_a_full_cap_reopens_once_the_report_that_filled_it_is_an_hour_old(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, signed_in: bool,
) -> None:
    """Remembered no longer than the table would refuse: the 2nd-newest report of a cap of 2 leaves the hour at now + 1 minute."""
    cap = "CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR" if signed_in else "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR"
    monkeypatch.setattr(client_error_report_service, cap, 2)
    user_id = uuid.uuid4() if signed_in else None
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(minutes=59), now - timedelta(minutes=10)], user_id=user_id)

    assert await stack.record_at(now, user_id=user_id) is None
    with stack.database_work() as work:
        assert await stack.record_at(now + timedelta(seconds=59), user_id=user_id) is None
    assert work == []

    assert await stack.record_at(now + timedelta(minutes=1, seconds=1), user_id=user_id) is not None


def test_both_hourly_caps_allow_at_least_one_report() -> None:
    assert CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR >= 1
    assert CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR >= 1


def test_a_cap_and_a_sender_limit_never_share_a_value() -> None:
    """Both key the one once-a-window warning dict."""
    assert {c.value for c in ClientErrorCap}.isdisjoint({s.value for s in ClientErrorSenderLimit})


def test_the_signed_out_row_ceiling_is_never_remembered_as_full() -> None:
    with pytest.raises(ValueError, match="never remembered"):
        ClientErrorLimits().remember_full_cap(ClientErrorCap.SIGNED_OUT_ROWS, datetime.now(timezone.utc))


@pytest.mark.anyio
async def test_the_cap_query_needs_a_cap_of_at_least_one_report(stack: ClientErrorsStack) -> None:
    async with stack.sessions() as session:
        with pytest.raises(ValueError, match="at least 1"):
            await client_error_report_repo.nth_newest_created_since(
                session, stack.model, datetime.now(timezone.utc), signed_in=False, n=0,
            )


@pytest.mark.anyio
async def test_a_sender_over_its_own_limit_logs_one_warning_per_window_without_report_text(
    stack: ClientErrorsStack, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING, logger=_ROUTER_LOGGER)

    def warnings() -> list[logging.LogRecord]:
        return [r for r in caplog.records if r.name == _ROUTER_LOGGER and r.levelno == logging.WARNING]

    noisy = _ip("203.0.113.7")
    for attempt in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR + 5):
        await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(message=f"flood text {attempt}"), headers=noisy)

    [signed_out] = warnings()
    assert "signed_out_sender" in signed_out.getMessage()
    for left_out in ("flood", "203.0.113"):
        assert left_out not in signed_out.getMessage()

    member = uuid.uuid4()
    for _ in range(CLIENT_ERROR_USER_MAX_PER_HOUR + 3):
        await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_user(member))

    assert len(warnings()) == 2
    assert "signed_in_sender" in warnings()[1].getMessage()
    assert str(member) not in warnings()[1].getMessage()

    stack.limits.reset()
    for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR + 1):
        await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=noisy)

    assert len(warnings()) == 3


@pytest.mark.anyio
async def test_a_report_its_own_limit_refuses_does_not_spend_the_app_wide_budget(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR", CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR + 1,
    )
    noisy = _ip("203.0.113.7")
    for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=noisy)).status_code == 204
    for _ in range(10):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=noisy)).status_code == 429

    other = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("198.51.100.9"))

    assert other.status_code == 204


@pytest.mark.anyio
async def test_a_tripped_cap_logs_one_warning_per_window_without_report_text(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING, logger=_SERVICE_LOGGER)

    def warnings() -> list[logging.LogRecord]:
        return [r for r in caplog.records if r.name == _SERVICE_LOGGER and r.levelno == logging.WARNING]

    await _fill_hourly_cap(stack, monkeypatch, signed_in=False)
    for host in range(5):
        body = report_body(message=f"flood text {host}")
        await stack.client.post(CLIENT_ERRORS_PATH, json=body, headers=_ip(f"203.0.113.{host}"))

    [warning] = warnings()
    assert "signed_out_hourly" in warning.getMessage()
    assert "flood" not in warning.getMessage()

    stack.limits.reset()
    await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=_ip("198.51.100.9"))
    assert len(warnings()) == 2


@pytest.mark.anyio
async def test_the_table_refusing_twice_in_one_window_logs_one_warning(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    """The second refusal reaches the table, not the remembered cap, so only the once-a-window guard keeps it quiet."""
    caplog.set_level(logging.WARNING, logger=_SERVICE_LOGGER)
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR", 2)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(minutes=30), now - timedelta(minutes=5)])

    # Refused by the table: full until the 2nd-newest report (now - 5 minutes) is an hour old.
    assert await stack.record_at(now) is None
    # Two more land meanwhile, so the cap is full again once that moment has passed.
    await stack.add_reports([now + timedelta(minutes=10), now + timedelta(minutes=20)])
    # Past the remembered moment, so the table is asked again, and refuses again.
    with stack.database_work() as work:
        assert await stack.record_at(now + timedelta(minutes=56)) is None
    assert work

    assert len([r for r in caplog.records if r.name == _SERVICE_LOGGER and r.levelno == logging.WARNING]) == 1


@pytest.mark.anyio
async def test_reset_forgets_every_senders_attempts(stack: ClientErrorsStack) -> None:
    sender = _ip("203.0.113.7")
    for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
        await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)
    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 429

    stack.limits.reset()

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 204


@pytest.mark.anyio
async def test_reports_past_retention_are_deleted_when_a_new_one_arrives(stack: ClientErrorsStack) -> None:
    now = datetime.now(timezone.utc)
    await stack.add_report(created_at=_expired(now))
    await stack.add_report(created_at=now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS - 1))

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204

    kept = await stack.reports()
    assert [report.message for report in kept] == ["old", "Turnstile error 300030"]


@pytest.mark.anyio
async def test_a_new_report_prunes_one_batch_oldest_first(stack: ClientErrorsStack) -> None:
    now = datetime.now(timezone.utc)
    extra = 30
    await stack.add_reports([_expired(now, minutes=minute) for minute in range(CLIENT_ERROR_PRUNE_BATCH_SIZE + extra)])

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204

    kept = await stack.reports()
    assert len(kept) == extra + 1
    # The oldest went; the newest expired ones wait for the next report.
    assert max(report.created_at for report in kept[:extra]).replace(tzinfo=timezone.utc) == _expired(now)


@pytest.mark.anyio
async def test_the_startup_prune_deletes_batch_by_batch_up_to_its_bound(stack: ClientErrorsStack) -> None:
    now = datetime.now(timezone.utc)
    await stack.add_reports([_expired(now, minutes=minute) for minute in range(CLIENT_ERROR_PRUNE_BATCH_SIZE * 2 + 10)])
    await stack.add_report(created_at=now)

    bounded = await prune_expired_client_errors(
        unit_of_work_factory=stack.unit_of_work, report_model=stack.model, max_batches=2,
    )
    assert bounded == CLIENT_ERROR_PRUNE_BATCH_SIZE * 2
    assert len(await stack.reports()) == 11

    await build_client_error_prune_hook(unit_of_work_factory=stack.unit_of_work, report_model=stack.model)()
    [kept] = await stack.reports()
    assert kept.created_at.replace(tzinfo=timezone.utc) == now


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("index", "where"),
    [
        ("ix_client_error_reports_signed_out_created_at", "user_id IS NULL"),
        ("ix_client_error_reports_error_code_created_at", "error_code IS NOT NULL"),
    ],
)
async def test_the_partial_indexes_are_partial_on_sqlite_too(stack: ClientErrorsStack, index: str, where: str) -> None:
    async with stack.engine.connect() as conn:
        definition = await conn.scalar(
            text("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = :name"), {"name": index},
        )
    assert definition is not None
    assert definition.endswith(f"WHERE {where}")


@pytest_asyncio.fixture()
async def stack() -> AsyncIterator[ClientErrorsStack]:
    built = ClientErrorsStack(sqlite_engine())
    async with built.engine.begin() as conn:
        await conn.run_sync(StackBase.metadata.create_all)
    yield built
    await built.close()

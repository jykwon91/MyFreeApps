"""``POST /errors``: who may send, what is refused, what is kept and for how long."""
from __future__ import annotations

import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
import pytest_asyncio
from fastapi import FastAPI, Request
from sqlalchemy import ForeignKey, select
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.pool import StaticPool

from platform_shared.api.client_errors_router import CLIENT_ERRORS_PATH, build_client_errors_router
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
    CLIENT_ERROR_LOGGER_NAME,
    CLIENT_ERROR_MESSAGE_MAX_LENGTH,
    CLIENT_ERROR_RETENTION_DAYS,
    CLIENT_ERROR_STACK_MAX_LENGTH,
    CLIENT_ERROR_USER_MAX_PER_HOUR,
)
from platform_shared.core.scrub_client_error_text import REDACTED
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.repositories import client_error_report_repo
from platform_shared.testing.sqlite_metadata import patch_metadata_for_sqlite

_USER_HEADER = "X-Test-User"
_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl"


class _Base(DeclarativeBase):
    pass


class _User(_Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)


class _Report(ClientErrorReportMixin, _Base):
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True,
    )


patch_metadata_for_sqlite(_Base.metadata)


class _Stack:
    def __init__(self) -> None:
        self.engine = create_async_engine(
            "sqlite+aiosqlite:///:memory:",
            poolclass=StaticPool,
            connect_args={"check_same_thread": False},
        )
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)

        async def current_user_optional(request: Request) -> SimpleNamespace | None:
            raw = request.headers.get(_USER_HEADER)
            return SimpleNamespace(id=uuid.UUID(raw)) if raw else None

        app = FastAPI()
        app.include_router(
            build_client_errors_router(
                current_user_optional=current_user_optional,
                get_db=self.get_db,
                unit_of_work_factory=self.unit_of_work,
                report_model=_Report,
            )
        )
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")

    async def get_db(self) -> AsyncIterator[AsyncSession]:
        async with self.sessions() as session:
            yield session

    @asynccontextmanager
    async def unit_of_work(self) -> AsyncIterator[AsyncSession]:
        async with self.sessions() as session:
            async with session.begin():
                yield session

    async def reports(self) -> list[_Report]:
        async with self.sessions() as session:
            return list((await session.execute(select(_Report).order_by(_Report.created_at))).scalars())

    async def add_report(self, *, created_at: datetime) -> None:
        async with self.unit_of_work() as session:
            session.add(_Report(platform="ios", kind="handled", message="old", created_at=created_at))


@pytest_asyncio.fixture()
async def stack() -> AsyncIterator[_Stack]:
    built = _Stack()
    async with built.engine.begin() as conn:
        await conn.run_sync(_Base.metadata.create_all)
    yield built
    await built.client.aclose()
    await built.engine.dispose()


def _report(**overrides: Any) -> dict[str, Any]:
    return {
        "platform": "android",
        "kind": "handled",
        "message": "Turnstile error 300030",
        "app_version": "1.4.2",
        "screen": "/register",
        "error_code": "300030",
        "tags": {"provider": "turnstile", "os_version": "15"},
        **overrides,
    }


@pytest.mark.anyio
async def test_a_signed_out_report_is_kept_without_a_user(stack: _Stack) -> None:
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=_report())

    assert response.status_code == 204
    [kept] = await stack.reports()
    assert kept.user_id is None
    assert (kept.platform, kept.kind, kept.error_code, kept.screen) == ("android", "handled", "300030", "/register")
    assert kept.tags == {"provider": "turnstile", "os_version": "15"}
    assert kept.app_version == "1.4.2"
    assert kept.created_at is not None


@pytest.mark.anyio
async def test_a_signed_in_report_names_the_user(stack: _Stack) -> None:
    user_id = uuid.uuid4()
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=_report(), headers={_USER_HEADER: str(user_id)})

    assert response.status_code == 204
    [kept] = await stack.reports()
    assert kept.user_id == user_id


@pytest.mark.anyio
async def test_a_fatal_error_keeps_when_it_happened(stack: _Stack) -> None:
    happened = datetime(2026, 11, 1, 8, 30, tzinfo=timezone.utc)
    body = _report(kind="fatal", error_code=None, occurred_at=happened.isoformat(), stack="Error: boom\n at x")

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204
    [kept] = await stack.reports()
    assert kept.kind == "fatal"
    assert kept.occurred_at is not None
    assert kept.occurred_at.replace(tzinfo=timezone.utc) == happened
    assert kept.stack == "Error: boom\n at x"


@pytest.mark.anyio
async def test_only_the_message_and_platform_and_kind_are_required(stack: _Stack) -> None:
    body = {"platform": "web", "kind": "uncaught", "message": "TypeError: x is undefined"}

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204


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
    ids=lambda overrides: next(iter(overrides)),
)
async def test_a_report_outside_the_schema_is_refused_and_not_kept(
    stack: _Stack, overrides: dict[str, Any],
) -> None:
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=_report(**overrides))

    assert response.status_code == 422
    assert await stack.reports() == []


@pytest.mark.anyio
async def test_emails_and_tokens_are_scrubbed_before_they_are_kept(stack: _Stack) -> None:
    body = _report(
        message="Sign-up failed for jane.doe@example.com",
        stack=f"Error: 401\n Authorization: Bearer {_JWT}\n at /auth?token=abc123secret",
        screen="/reset?email=bob@example.org",
        tags={"operation": "refresh for amy@example.net"},
    )

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=body)).status_code == 204
    [kept] = await stack.reports()
    assert kept.message == "Sign-up failed for ***@example.com"
    assert kept.stack is not None
    assert _JWT not in kept.stack and "abc123secret" not in kept.stack
    assert REDACTED in kept.stack
    assert kept.screen == "/reset?email=***@example.org"
    assert kept.tags == {"operation": "refresh for ***@example.net"}


@pytest.mark.anyio
async def test_each_report_is_logged_at_warning_without_pii(
    stack: _Stack, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING, logger=CLIENT_ERROR_LOGGER_NAME)
    body = _report(message="Failed for jane.doe@example.com")

    await stack.client.post(CLIENT_ERRORS_PATH, json=body)

    [record] = [r for r in caplog.records if r.name == CLIENT_ERROR_LOGGER_NAME]
    assert record.levelno == logging.WARNING
    text = record.getMessage()
    assert "platform=android" in text and "code=300030" in text and "screen=/register" in text
    assert "jane.doe" not in text
    assert "***@example.com" in text


@pytest.mark.anyio
async def test_signed_out_reports_are_limited_per_client_ip(stack: _Stack) -> None:
    first_ip = {"X-Forwarded-For": "203.0.113.7"}
    for _ in range(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=_report(), headers=first_ip)).status_code == 204

    refused = await stack.client.post(CLIENT_ERRORS_PATH, json=_report(), headers=first_ip)
    other_ip = await stack.client.post(
        CLIENT_ERRORS_PATH, json=_report(), headers={"X-Forwarded-For": "198.51.100.9"},
    )

    assert refused.status_code == 429
    assert other_ip.status_code == 204
    assert len(await stack.reports()) == CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR + 1


@pytest.mark.anyio
async def test_signed_in_reports_are_limited_per_user_not_per_ip(stack: _Stack) -> None:
    shared_ip = "203.0.113.7"
    user = {_USER_HEADER: str(uuid.uuid4()), "X-Forwarded-For": shared_ip}
    for _ in range(CLIENT_ERROR_USER_MAX_PER_HOUR):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=_report(), headers=user)).status_code == 204

    refused = await stack.client.post(CLIENT_ERRORS_PATH, json=_report(), headers=user)
    # Another user on the same carrier IP, and a signed-out phone there, have their own buckets.
    other_user = await stack.client.post(
        CLIENT_ERRORS_PATH, json=_report(), headers={_USER_HEADER: str(uuid.uuid4()), "X-Forwarded-For": shared_ip},
    )
    signed_out = await stack.client.post(CLIENT_ERRORS_PATH, json=_report(), headers={"X-Forwarded-For": shared_ip})

    assert refused.status_code == 429
    assert other_user.status_code == 204
    assert signed_out.status_code == 204


@pytest.mark.anyio
async def test_reports_past_retention_are_deleted_when_a_new_one_arrives(stack: _Stack) -> None:
    now = datetime.now(timezone.utc)
    await stack.add_report(created_at=now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS, hours=1))
    await stack.add_report(created_at=now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS - 1))

    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=_report())).status_code == 204

    kept = await stack.reports()
    assert [report.message for report in kept] == ["old", "Turnstile error 300030"]


@pytest.mark.anyio
async def test_reports_are_found_and_deleted_by_a_literal_piece_of_their_message(stack: _Stack) -> None:
    for message in ("marker_1 failed", "marker%1 failed", "unrelated"):
        assert (await stack.client.post(CLIENT_ERRORS_PATH, json=_report(message=message))).status_code == 204

    async with stack.sessions() as session:
        found = await client_error_report_repo.list_with_message_containing(session, _Report, "marker%1")
    assert [report.message for report in found] == ["marker%1 failed"]

    async with stack.unit_of_work() as session:
        deleted = await client_error_report_repo.delete_with_message_containing(session, _Report, "marker_1")
    assert deleted == 1
    assert sorted(report.message for report in await stack.reports()) == ["marker%1 failed", "unrelated"]

"""``POST /errors`` on a real Postgres: what fits its columns, and how prunes and evictions share the table.

Each test gets its own schema, dropped when it ends.
"""
from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
import pytest_asyncio
from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import create_async_engine

from platform_shared.api.client_errors_router import CLIENT_ERRORS_PATH
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
    CLIENT_ERROR_CODE_MAX_LENGTH,
    CLIENT_ERROR_MESSAGE_MAX_LENGTH,
    CLIENT_ERROR_PRUNE_BATCH_SIZE,
    CLIENT_ERROR_RETENTION_DAYS,
    CLIENT_ERROR_SCREEN_MAX_LENGTH,
    CLIENT_ERROR_STACK_MAX_LENGTH,
    CLIENT_ERROR_TAG_VALUE_MAX_LENGTH,
)
from platform_shared.core.scrub_client_error_text import REDACTED
from platform_shared.repositories import client_error_report_repo
from platform_shared.services import client_error_report_service
from tests.client_errors_stack import USER_HEADER, ClientErrorsStack, PostgresBase, PostgresReport, report_body
from tests.postgres_test_url import postgres_test_url


@pytest_asyncio.fixture()
async def stack() -> AsyncIterator[ClientErrorsStack]:
    url = postgres_test_url()
    schema = f"client_errors_{uuid.uuid4().hex[:12]}"
    admin = create_async_engine(url)
    async with admin.begin() as conn:
        await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_async_engine(url, connect_args={"server_settings": {"search_path": schema}})
    built = ClientErrorsStack(engine, PostgresReport)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(PostgresBase.metadata.create_all)
        yield built
    finally:
        await built.close()
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        await admin.dispose()


def _repeat_to(piece: str, length: int) -> str:
    return (piece * (length // len(piece) + 1))[:length]


@pytest.mark.anyio
async def test_every_field_at_its_cap_still_fits_after_scrubbing(stack: ClientErrorsStack) -> None:
    # Scrubbing makes each of these longer: "token=a" becomes "token=[redacted]",
    # "a@b.co" becomes "***@b.co".
    body = report_body(
        message=_repeat_to("token=a a@b.co é ", CLIENT_ERROR_MESSAGE_MAX_LENGTH),
        stack=_repeat_to("token=a a@b.co 字\n", CLIENT_ERROR_STACK_MAX_LENGTH),
        screen="/" + "a" * (CLIENT_ERROR_SCREEN_MAX_LENGTH - 1),
        app_version="1" * CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
        error_code="a" * CLIENT_ERROR_CODE_MAX_LENGTH,
        tags={"operation": _repeat_to("a@b.co ", CLIENT_ERROR_TAG_VALUE_MAX_LENGTH)},
    )

    response = await stack.client.post(CLIENT_ERRORS_PATH, json=body)

    assert response.status_code == 204, response.text
    [kept] = await stack.reports()
    assert kept.message.startswith(f"token={REDACTED} ***@b.co é ")
    assert len(kept.message.encode()) <= CLIENT_ERROR_MESSAGE_MAX_LENGTH
    assert kept.stack is not None and len(kept.stack.encode()) <= CLIENT_ERROR_STACK_MAX_LENGTH
    assert kept.screen is not None and len(kept.screen.encode()) <= CLIENT_ERROR_SCREEN_MAX_LENGTH
    assert "a@b.co" not in kept.message and "a@b.co" not in kept.stack
    assert len(kept.tags["operation"].encode()) <= CLIENT_ERROR_TAG_VALUE_MAX_LENGTH
    assert "a@b.co" not in kept.tags["operation"]


@pytest.mark.anyio
async def test_a_nul_and_a_lone_surrogate_are_stored(stack: ClientErrorsStack) -> None:
    # JSON carries both as escapes; httpx would refuse to encode the surrogate itself.
    body = json.dumps(report_body(message="before\x00after \ud800 end"))

    response = await stack.client.post(CLIENT_ERRORS_PATH, content=body, headers={"Content-Type": "application/json"})
    assert response.status_code == 204, response.text
    [kept] = await stack.reports()
    assert kept.message == "before�after � end"


@pytest.mark.anyio
@pytest.mark.parametrize("signed_in", [False, True])
async def test_a_full_cap_is_refused_without_a_connection_until_the_report_that_filled_it_is_an_hour_old(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch, signed_in: bool,
) -> None:
    cap = "CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR" if signed_in else "CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR"
    monkeypatch.setattr(client_error_report_service, cap, 2)
    user_id = await stack.add_user() if signed_in else None
    sender = {USER_HEADER: str(user_id)} if user_id else {}
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(minutes=59), now - timedelta(minutes=10)], user_id=user_id)
    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 429

    with stack.database_work() as work:
        for _ in range(30):
            assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers=sender)).status_code == 429
        assert await stack.record_at(now + timedelta(seconds=59), user_id=user_id) is None
        assert work == []
        # A control: this setup does record database work, so the empty list above means something.
        await stack.reports()
    assert work

    assert await stack.record_at(now + timedelta(minutes=1, seconds=1), user_id=user_id) is not None


@pytest.mark.anyio
async def test_two_prunes_at_once_split_the_rows_without_waiting(stack: ClientErrorsStack) -> None:
    now = datetime.now(timezone.utc)
    expired = now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS, hours=1)
    await stack.add_reports([expired - timedelta(minutes=minute) for minute in range(CLIENT_ERROR_PRUNE_BATCH_SIZE * 2)])
    cutoff = now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS)

    async with stack.sessions() as first, stack.sessions() as second:
        async with first.begin():
            first_deleted = await client_error_report_repo.delete_batch_created_before(
                first, stack.model, cutoff, CLIENT_ERROR_PRUNE_BATCH_SIZE,
            )
            # The first transaction still holds its rows: the second skips them.
            async with second.begin():
                second_deleted = await asyncio.wait_for(
                    client_error_report_repo.delete_batch_created_before(
                        second, stack.model, cutoff, CLIENT_ERROR_PRUNE_BATCH_SIZE,
                    ),
                    timeout=5,
                )

    assert (first_deleted, second_deleted) == (CLIENT_ERROR_PRUNE_BATCH_SIZE, CLIENT_ERROR_PRUNE_BATCH_SIZE)
    assert await stack.reports() == []


@pytest.mark.anyio
async def test_at_the_ceiling_a_signed_out_report_replaces_the_oldest_signed_out_one(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", 2)
    now = datetime.now(timezone.utc)
    member = await stack.add_user()
    await stack.add_report(created_at=now - timedelta(days=10), user_id=member)
    await stack.add_reports([now - timedelta(days=2), now - timedelta(days=1)])

    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())

    assert response.status_code == 204, response.text
    kept = await stack.reports()
    assert [(report.user_id, report.message) for report in kept] == [
        (member, "old"), (None, "old"), (None, "Turnstile error 300030"),
    ]
    assert kept[1].created_at == now - timedelta(days=1)


@pytest.mark.anyio
async def test_two_evictions_at_once_take_different_rows_without_waiting(stack: ClientErrorsStack) -> None:
    now = datetime.now(timezone.utc)
    member = await stack.add_user()
    await stack.add_report(created_at=now - timedelta(days=10), user_id=member)
    await stack.add_reports([now - timedelta(days=day) for day in (3, 2, 1)])

    async with stack.sessions() as first, stack.sessions() as second:
        async with first.begin():
            first_deleted = await client_error_report_repo.delete_oldest_signed_out(first, stack.model, 1)
            # The first transaction still holds the oldest signed-out row: the second takes the next one.
            async with second.begin():
                second_deleted = await asyncio.wait_for(
                    client_error_report_repo.delete_oldest_signed_out(second, stack.model, 1), timeout=5,
                )

    assert (first_deleted, second_deleted) == (1, 1)
    kept = await stack.reports()
    assert [(report.user_id, report.created_at) for report in kept] == [
        (member, now - timedelta(days=10)), (None, now - timedelta(days=1)),
    ]


@pytest.mark.anyio
async def test_reports_that_all_count_before_any_evicts_overshoot_and_the_next_one_restores_the_ceiling(
    stack: ClientErrorsStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    ceiling = 3
    together = 4
    monkeypatch.setattr(client_error_report_service, "CLIENT_ERROR_SIGNED_OUT_ROW_CEILING", ceiling)
    now = datetime.now(timezone.utc)
    await stack.add_reports([now - timedelta(days=day) for day in range(ceiling, 0, -1)])
    counted = asyncio.Barrier(together)
    count = client_error_report_repo.count_signed_out_up_to

    async def count_then_wait_for_the_others(*args: Any, **kwargs: Any) -> int:
        stored = await count(*args, **kwargs)
        await counted.wait()
        return stored

    with pytest.MonkeyPatch.context() as race:
        race.setattr(client_error_report_repo, "count_signed_out_up_to", count_then_wait_for_the_others)
        responses = await asyncio.wait_for(
            asyncio.gather(*(
                stack.client.post(CLIENT_ERRORS_PATH, json=report_body(), headers={"X-Forwarded-For": f"203.0.113.{host}"})
                for host in range(together)
            )),
            timeout=10,
        )

    # Each counted the ceiling and evicted one; the old rows ran out, so one more row than the ceiling is kept.
    assert [response.status_code for response in responses] == [204] * together
    assert [report.message for report in await stack.reports()] == ["Turnstile error 300030"] * together
    assert (await stack.client.post(CLIENT_ERRORS_PATH, json=report_body())).status_code == 204
    assert len(await stack.reports()) == ceiling


@pytest.mark.anyio
async def test_the_error_code_index_holds_only_reports_with_a_code(stack: ClientErrorsStack) -> None:
    async with stack.engine.connect() as conn:
        definition = await conn.scalar(
            text(
                "SELECT indexdef FROM pg_indexes "
                "WHERE indexname = 'ix_client_error_reports_error_code_created_at' "
                "AND schemaname = current_schema()"
            )
        )
    assert definition is not None
    assert "WHERE (error_code IS NOT NULL)" in definition


@pytest.mark.anyio
async def test_the_signed_out_index_holds_only_signed_out_reports_by_age(stack: ClientErrorsStack) -> None:
    async with stack.engine.connect() as conn:
        definition = await conn.scalar(
            text(
                "SELECT indexdef FROM pg_indexes "
                "WHERE indexname = 'ix_client_error_reports_signed_out_created_at' "
                "AND schemaname = current_schema()"
            )
        )
    assert definition is not None
    assert "(created_at) WHERE (user_id IS NULL)" in definition


@pytest.mark.anyio
async def test_making_room_reads_the_signed_out_index(stack: ClientErrorsStack) -> None:
    """The eviction's plan walks only signed-out reports, not every older signed-in one in the created_at index."""
    now = datetime.now(timezone.utc)
    user_id = await stack.add_user()
    await stack.add_reports([now - timedelta(minutes=minute) for minute in range(3000)], user_id=user_id)
    await stack.add_reports([now - timedelta(minutes=minute, seconds=30) for minute in range(0, 3000, 3)])
    evictions: list[tuple[str, Any]] = []

    def capture(_conn: Any, _cursor: Any, statement: str, parameters: Any, _context: Any, _many: bool) -> None:
        if statement.startswith("WITH batch AS MATERIALIZED"):
            evictions.append((statement, parameters))

    event.listen(stack.engine.sync_engine, "before_cursor_execute", capture)
    try:
        async with stack.sessions() as session:
            await client_error_report_repo.delete_oldest_signed_out(session, PostgresReport, 1)
            await session.rollback()
    finally:
        event.remove(stack.engine.sync_engine, "before_cursor_execute", capture)
    [(statement, parameters)] = evictions

    async with stack.engine.connect() as conn:
        await conn.execute(text("ANALYZE client_error_reports"))
        plan = "\n".join(row[0] for row in await conn.exec_driver_sql(f"EXPLAIN {statement}", parameters))

    assert "ix_client_error_reports_signed_out_created_at" in plan, plan

"""The locking read of a payee rule's past rows runs on the real database.

SQLite drops ``FOR UPDATE``, so only Postgres proves the statement (newest rows
chosen in a subquery, then locked in id order) is accepted and does what it
says. Needs ``MBK_TEST_POSTGRES_URL`` (see ``transaction_postgres_support``).
"""
import asyncio
import datetime as dt
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.core.vendors import normalize_vendor
from app.models.transactions.transaction import Transaction
from app.repositories.classification import payee_rule_match_repo
from tests.transaction_postgres_support import POSTGRES_URL, Workspace, a_transaction, open_workspace, requires_postgres

pytestmark = requires_postgres

PATTERN = normalize_vendor("CenterPoint Energy")


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


async def _commit_rows(ws: Workspace, days: list[int]) -> list[Transaction]:
    rows = [a_transaction(ws) for _ in days]
    for row, day in zip(rows, days, strict=True):
        row.transaction_date = dt.date(2026, 8, day)
    async with ws.sessions() as db, db.begin():
        db.add_all(rows)
    return rows


@pytest.mark.asyncio
async def test_the_locking_read_returns_the_newest_rows_newest_first(workspace: Workspace) -> None:
    await _commit_rows(workspace, [3, 9, 1, 7])
    async with workspace.sessions() as db, db.begin():
        found = await payee_rule_match_repo.list_unfiled_from_payee(
            db, workspace.org_id, PATTERN, limit=3, lock=True,
        )

    assert [row.transaction_date.day for row in found] == [9, 7, 3]


@pytest.mark.asyncio
async def test_the_locking_read_holds_its_rows_until_the_transaction_ends(workspace: Workspace) -> None:
    rows = await _commit_rows(workspace, [3, 9])
    async with workspace.sessions() as locker, workspace.sessions() as other:
        await payee_rule_match_repo.list_unfiled_from_payee(
            locker, workspace.org_id, PATTERN, limit=10, lock=True,
        )
        waiting = asyncio.create_task(
            other.execute(select(Transaction.id).where(Transaction.id == rows[0].id).with_for_update(nowait=False))
        )
        _, still_waiting = await asyncio.wait({waiting}, timeout=1.0)
        assert still_waiting, "the rows should stay locked until the locking session ends"

        await locker.rollback()
        await asyncio.wait_for(waiting, timeout=10)
        await other.rollback()

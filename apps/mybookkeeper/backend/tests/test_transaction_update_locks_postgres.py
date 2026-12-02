"""Editing a transaction takes its row lock before reading it, on the real database.

An edit can rescale or clear a split row's shares, so it must not read them while
another writer is changing them. SQLite ignores ``FOR UPDATE``, so this needs
Postgres: ``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated
with ``alembic upgrade head``. Skipped otherwise. Rows are committed, so
everything is deleted again at the end.
"""
import asyncio
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from decimal import Decimal
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import worker_context
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import transaction_repo
from app.services.transactions import transaction_service
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    an_even_split,
    open_workspace,
    requires_postgres,
)

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


@pytest.fixture(autouse=True)
def _service_uses_the_workspace(workspace: Workspace) -> Iterator[None]:
    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        async with workspace.sessions() as db, db.begin():
            yield db

    with patch("app.services.transactions.transaction_service.unit_of_work", _unit_of_work):
        yield


async def _commit_a_split(ws: Workspace) -> uuid.UUID:
    txn = a_transaction(ws)
    txn.property_splits = an_even_split(ws)
    async with ws.sessions() as db, db.begin():
        db.add(txn)
    return txn.id


@pytest.mark.asyncio
async def test_an_edit_waits_for_a_session_holding_the_row_before_it_reads_it(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    ctx = worker_context(workspace.org_id, workspace.user_id)
    async with workspace.sessions() as holder:
        await transaction_repo.lock_live_transaction(holder, txn_id, workspace.org_id)

        # Nothing is changed, so only the lock taken up front can make this wait.
        edit = asyncio.create_task(transaction_service.update_transaction(ctx, txn_id, {}))
        _, still_waiting = await asyncio.wait({edit}, timeout=1.0)
        assert still_waiting, "the edit should wait for the session holding the row"

        await holder.rollback()
        assert await asyncio.wait_for(edit, timeout=10) is not None


@pytest.mark.asyncio
async def test_a_missing_or_other_orgs_row_is_not_edited(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)

    assert await transaction_service.update_transaction(
        worker_context(workspace.org_id, workspace.user_id), uuid.uuid4(), {},
    ) is None
    assert await transaction_service.update_transaction(
        worker_context(uuid.uuid4(), workspace.user_id), txn_id, {},
    ) is None


@pytest.mark.asyncio
async def test_a_new_amount_rescales_the_shares_and_commits(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    ctx = worker_context(workspace.org_id, workspace.user_id)

    await transaction_service.update_transaction(ctx, txn_id, {"amount": Decimal("200.00")})

    async with workspace.sessions() as db:
        txn = (await db.execute(select(Transaction).where(Transaction.id == txn_id))).scalar_one()
        assert txn.amount == Decimal("200.00")
        assert sum(share.amount for share in txn.property_splits) == Decimal("200.00")

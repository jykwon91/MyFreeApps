"""Deleting a property can't race a transaction being filed under it, on the real database.

SQLite ignores ``FOR UPDATE`` and has no concurrent writers, so this needs
Postgres: ``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated
with ``alembic upgrade head``. Skipped otherwise.
"""
import asyncio
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.repositories import property_repo
from app.services.properties import property_service
from app.services.properties.property_has_tax_records_error import PropertyHasTaxRecordsError
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    an_even_split,
    open_workspace,
    requires_postgres,
)

pytestmark = requires_postgres

# Long enough for a writer queued behind a lock to be seen waiting.
_WAIT = 0.6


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

    with patch.object(property_service, "unit_of_work", _unit_of_work):
        yield


def _delete(ws: Workspace) -> "asyncio.Task[bool]":
    ctx = RequestContext(organization_id=ws.org_id, user_id=ws.user_id, org_role=OrgRole.OWNER)
    return asyncio.create_task(property_service.delete_property(ctx, ws.old_house))


def _filed(ws: Workspace, *, split: bool) -> Transaction:
    if not split:
        return a_transaction(ws, property_id=ws.old_house)
    txn = a_transaction(ws)
    txn.property_splits = an_even_split(ws)
    return txn


async def _house_exists(ws: Workspace) -> bool:
    async with ws.sessions() as db:
        return (await db.execute(select(Property.id).where(Property.id == ws.old_house))).first() is not None


@pytest.mark.asyncio
@pytest.mark.parametrize("split", [False, True])
async def test_a_delete_waits_for_a_transaction_being_filed_and_then_refuses(
    workspace: Workspace, split: bool,
) -> None:
    async with workspace.sessions() as db, db.begin():
        db.add(_filed(workspace, split=split))
        await db.flush()
        delete = _delete(workspace)
        done, _ = await asyncio.wait({delete}, timeout=_WAIT)
        assert not done, "the delete didn't wait for the uncommitted transaction"

    with pytest.raises(PropertyHasTaxRecordsError):
        await asyncio.wait_for(delete, timeout=20)
    assert await _house_exists(workspace)


@pytest.mark.asyncio
async def test_a_transaction_filed_during_a_delete_is_refused_not_left_unassigned(workspace: Workspace) -> None:
    """The delete has found no transactions but not committed; one filed now must not end up under no property."""
    txn_id: uuid.UUID | None = None
    checked, release = asyncio.Event(), asyncio.Event()
    real = property_repo.delete

    async def pause_then_delete(db: AsyncSession, prop: Property) -> None:
        checked.set()
        await release.wait()
        await real(db, prop)

    async def file_one() -> None:
        nonlocal txn_id
        async with workspace.sessions() as db, db.begin():
            txn = _filed(workspace, split=False)
            txn_id = txn.id
            db.add(txn)

    with patch.object(property_repo, "delete", pause_then_delete):
        delete = _delete(workspace)
        await asyncio.wait_for(checked.wait(), timeout=20)
        writer = asyncio.create_task(file_one())
        done, _ = await asyncio.wait({writer}, timeout=_WAIT)
        release.set()
        assert not done, "the writer didn't wait for the delete"
        assert await asyncio.wait_for(delete, timeout=20) is True

    with pytest.raises(IntegrityError):
        await asyncio.wait_for(writer, timeout=20)
    async with workspace.sessions() as db:
        assert (await db.execute(select(Transaction.id).where(Transaction.id == txn_id))).first() is None

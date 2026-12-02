"""Personal transactions never carry a property, on the real database.

The migration's ``chk_txn_personal_no_property`` refuses one, and the admin
"reassign property" bulk update (raw SQL with ``ILIKE``, which SQLite can't
run) leaves personal rows out instead of failing on the constraint, and split rows
out instead of giving them a property beside their shares.

Needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database
migrated with ``alembic upgrade head``. Skipped otherwise. Rows are committed,
so everything is deleted again at the end.
"""
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.repositories import db_admin_repo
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


@pytest.mark.asyncio
async def test_the_database_refuses_a_personal_row_with_a_property(workspace: Workspace) -> None:
    async with workspace.sessions() as db:
        db.add(a_transaction(workspace, scope="personal", property_id=workspace.old_house))
        with pytest.raises(IntegrityError, match="chk_txn_personal_no_property"):
            await db.commit()


@pytest.mark.asyncio
async def test_admin_reassign_moves_rental_rows_and_leaves_personal_ones(workspace: Workspace) -> None:
    rental = a_transaction(workspace, property_id=workspace.old_house)
    personal = a_transaction(workspace, scope="personal")
    async with workspace.sessions() as db, db.begin():
        db.add_all([rental, personal])

    async with workspace.sessions() as db, db.begin():
        counts = await db_admin_repo.bulk_update_property(
            db, str(workspace.org_id), "centerpoint", "centerpoint-aug", str(workspace.new_house),
        )

    assert (counts.updated, counts.skipped_split, counts.skipped_personal) == (1, 0, 1)
    async with workspace.sessions() as db:
        rows = dict((await db.execute(
            select(Transaction.id, Transaction.property_id).where(Transaction.id.in_([rental.id, personal.id]))
        )).all())
    assert rows == {rental.id: workspace.new_house, personal.id: None}


@pytest.mark.asyncio
async def test_admin_reassign_leaves_split_rows_alone(workspace: Workspace) -> None:
    single = a_transaction(workspace, property_id=workspace.old_house)
    split = a_transaction(workspace)
    split.property_splits = an_even_split(workspace)
    async with workspace.sessions() as db, db.begin():
        db.add_all([single, split])

    async with workspace.sessions() as db, db.begin():
        counts = await db_admin_repo.bulk_update_property(
            db, str(workspace.org_id), "centerpoint", "centerpoint-aug", str(workspace.new_house),
        )

    assert (counts.updated, counts.skipped_split, counts.skipped_personal) == (1, 1, 0)
    async with workspace.sessions() as db:
        rows = dict((await db.execute(
            select(Transaction.id, Transaction.property_id).where(Transaction.id.in_([single.id, split.id]))
        )).all())
        shares = (await db.execute(
            select(TransactionPropertySplit.transaction_id).where(TransactionPropertySplit.transaction_id == split.id)
        )).all()
    assert rows == {single.id: workspace.new_house, split.id: None}
    assert len(shares) == 2

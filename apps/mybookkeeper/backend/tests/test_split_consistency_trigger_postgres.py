"""The database refuses an inconsistent split transaction, on the real database.

The ``splitconsist261201`` migration adds deferred constraint triggers: a live
transaction with property shares must have no ``property_id``, not be personal
or a transfer, have two or more shares, and have shares adding up to its
amount. SQLite has no constraint triggers, so this needs Postgres: set
``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database migrated with
``alembic upgrade head``. Skipped otherwise. Rows are committed, so everything
is deleted again at the end.
"""
import importlib.util
import uuid
from collections.abc import AsyncIterator, Callable
from decimal import Decimal
from pathlib import Path
from types import ModuleType

import pytest
import pytest_asyncio
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import select, text, update
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.repositories.transactions import property_split_repo
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    an_even_split,
    open_workspace,
    requires_postgres,
)

pytestmark = requires_postgres

CHECK_VIOLATION = "23514"
MIGRATION_FILE = (
    Path(__file__).resolve().parents[1] / "alembic" / "versions"
    / "splitconsist261201_split_transactions_stay_consistent.py"
)


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


async def _commit_a_split(ws: Workspace) -> uuid.UUID:
    txn = a_transaction(ws)
    txn.property_splits = an_even_split(ws)
    async with ws.sessions() as db, db.begin():
        db.add(txn)
    return txn.id


async def _commit_refused(db: AsyncSession, message: str) -> None:
    with pytest.raises(IntegrityError, match=message) as refused:
        await db.commit()
    assert getattr(refused.value.orig, "sqlstate", None) == CHECK_VIOLATION


async def _loaded(db: AsyncSession, txn_id: uuid.UUID) -> Transaction:
    return (await db.execute(select(Transaction).where(Transaction.id == txn_id))).scalar_one()


@pytest.mark.asyncio
async def test_a_consistent_split_commits(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        assert len((await _loaded(db, txn_id)).property_splits) == 2


@pytest.mark.asyncio
async def test_the_check_waits_for_the_commit(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        txn = await _loaded(db, txn_id)
        txn.property_id = workspace.old_house
        await db.flush()
        await _commit_refused(db, "has a property_id beside its shares")


@pytest.mark.asyncio
async def test_a_split_row_cannot_be_given_a_property(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        (await _loaded(db, txn_id)).property_id = workspace.old_house
        await _commit_refused(db, "has a property_id beside its shares")


@pytest.mark.asyncio
async def test_a_split_row_cannot_become_personal(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        (await _loaded(db, txn_id)).transaction_scope = "personal"
        await _commit_refused(db, "cannot be split across properties")


@pytest.mark.asyncio
async def test_a_split_row_cannot_become_a_transfer(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        txn = await _loaded(db, txn_id)
        txn.transaction_type = "transfer"
        txn.category = "transfer"
        await _commit_refused(db, "cannot be split across properties")


@pytest.mark.asyncio
async def test_a_split_row_cannot_be_left_with_one_share(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        txn = await _loaded(db, txn_id)
        txn.property_splits.pop()
        await _commit_refused(db, "fewer than two shares")


@pytest.mark.asyncio
async def test_a_new_row_cannot_be_inserted_with_one_share(workspace: Workspace) -> None:
    txn = a_transaction(workspace)
    txn.property_splits = an_even_split(workspace)[:1]
    async with workspace.sessions() as db:
        db.add(txn)
        await _commit_refused(db, "fewer than two shares")


@pytest.mark.asyncio
async def test_a_new_row_cannot_be_inserted_with_a_property_and_shares(workspace: Workspace) -> None:
    txn = a_transaction(workspace, property_id=workspace.old_house)
    txn.property_splits = an_even_split(workspace)
    async with workspace.sessions() as db:
        db.add(txn)
        await _commit_refused(db, "has a property_id beside its shares")


@pytest.mark.asyncio
async def test_the_amount_cannot_drift_from_the_shares(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        (await _loaded(db, txn_id)).amount = Decimal("200.00")
        await _commit_refused(db, "shares adding up to")


@pytest.mark.asyncio
async def test_a_share_cannot_drift_from_the_amount(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db:
        (await _loaded(db, txn_id)).property_splits[0].amount = Decimal("70.00")
        await _commit_refused(db, "shares adding up to")


@pytest.mark.asyncio
async def test_the_amount_and_its_shares_can_change_together(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        txn = await _loaded(db, txn_id)
        txn.amount = Decimal("200.00")
        property_split_repo.set_share_amounts(txn, [Decimal("100.00"), Decimal("100.00")])


@pytest.mark.asyncio
async def test_a_merge_that_gives_a_split_row_one_property_commits(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        txn = await _loaded(db, txn_id)
        txn.property_id = workspace.old_house
        await db.flush()
        property_split_repo.clear_shares(txn)
    async with workspace.sessions() as db:
        txn = await _loaded(db, txn_id)
        assert (txn.property_id, txn.property_splits) == (workspace.old_house, [])


@pytest.mark.asyncio
async def test_a_merge_that_rewrites_the_shares_after_the_amount_commits(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        txn = await _loaded(db, txn_id)
        txn.amount = Decimal("200.00")
        await db.flush()
        await property_split_repo.replace_shares(
            db, txn, [(workspace.old_house, Decimal("120.00")), (workspace.new_house, Decimal("80.00"))],
        )
    async with workspace.sessions() as db:
        shares = (await _loaded(db, txn_id)).property_splits
        assert sorted(share.amount for share in shares) == [Decimal("80.00"), Decimal("120.00")]


@pytest.mark.asyncio
async def test_a_single_property_row_can_take_a_split_in_one_unit_of_work(workspace: Workspace) -> None:
    txn = a_transaction(workspace, property_id=workspace.old_house)
    async with workspace.sessions() as db, db.begin():
        db.add(txn)
    async with workspace.sessions() as db, db.begin():
        loaded = await _loaded(db, txn.id)
        loaded.property_id = None
        await db.flush()
        await property_split_repo.replace_shares(
            db, loaded, [(workspace.old_house, Decimal("60.25")), (workspace.new_house, Decimal("60.25"))],
        )


@pytest.mark.asyncio
async def test_a_soft_deleted_row_is_not_checked(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        txn = await _loaded(db, txn_id)
        txn.property_id = workspace.old_house
        txn.deleted_at = txn.created_at


@pytest.mark.asyncio
async def test_restoring_a_row_whose_shares_went_stale_is_refused(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        txn = await _loaded(db, txn_id)
        txn.deleted_at = txn.created_at
        txn.amount = Decimal("999.00")
    async with workspace.sessions() as db:
        (await _loaded(db, txn_id)).deleted_at = None
        await _commit_refused(db, "shares adding up to")


@pytest.mark.asyncio
async def test_deleting_a_split_row_takes_its_shares_without_tripping_the_check(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        await db.delete(await _loaded(db, txn_id))
    async with workspace.sessions() as db:
        left = (await db.execute(
            select(TransactionPropertySplit.id).where(TransactionPropertySplit.transaction_id == txn_id)
        )).all()
        assert left == []


async def _a_third_house(ws: Workspace) -> uuid.UUID:
    house_id = uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(Property(id=house_id, organization_id=ws.org_id, user_id=ws.user_id, name="6736 Peerless"))
    return house_id


async def _split_of_two(ws: Workspace) -> tuple[uuid.UUID, uuid.UUID]:
    """A split of $100.00 across the old and the new house (and the id of the new house's share)."""
    txn = a_transaction(ws, amount=Decimal("100.00"))
    txn.property_splits = [
        TransactionPropertySplit(property_id=ws.old_house, amount=Decimal("50.00")),
        TransactionPropertySplit(property_id=ws.new_house, amount=Decimal("50.00")),
    ]
    async with ws.sessions() as db, db.begin():
        db.add(txn)
    return txn.id, txn.property_splits[1].id


async def _a_split_for_a_third_house(ws: Workspace, third_house: uuid.UUID) -> uuid.UUID:
    """A split of $100.00 across the third house and the old house, ready to take the new house's share."""
    txn = a_transaction(ws, amount=Decimal("100.00"))
    txn.property_splits = [
        TransactionPropertySplit(property_id=third_house, amount=Decimal("50.00")),
        TransactionPropertySplit(property_id=ws.old_house, amount=Decimal("50.00")),
    ]
    async with ws.sessions() as db, db.begin():
        db.add(txn)
    return txn.id


async def _move_share(db: AsyncSession, share_id: uuid.UUID, to_txn_id: uuid.UUID, new_amount: Decimal) -> None:
    """Hand a share to another transaction, and raise that transaction's amount to match."""
    await db.execute(
        update(TransactionPropertySplit).where(TransactionPropertySplit.id == share_id).values(transaction_id=to_txn_id)
    )
    await db.execute(update(Transaction).where(Transaction.id == to_txn_id).values(amount=new_amount))


@pytest.mark.asyncio
async def test_moving_a_share_off_a_split_row_is_refused_even_though_the_receiving_row_stays_valid(
    workspace: Workspace,
) -> None:
    third = await _a_third_house(workspace)
    losing_id, moving_share_id = await _split_of_two(workspace)
    receiving_id = await _a_split_for_a_third_house(workspace, third)
    async with workspace.sessions() as db:
        # The receiving row now has three shares adding up to its raised amount, so only the row
        # the share left is broken: one share, $50.00 of $100.00. Only a check on the share's old
        # transaction sees that.
        await _move_share(db, moving_share_id, receiving_id, Decimal("150.00"))
        await _commit_refused(db, f"split transaction {losing_id}")


@pytest.mark.asyncio
async def test_moving_a_share_between_rows_that_both_stay_valid_commits(workspace: Workspace) -> None:
    third = await _a_third_house(workspace)
    # A $150.00 split of three, one share of which moves to a $50.00 split of two (the old house and the third).
    giving = a_transaction(workspace, amount=Decimal("150.00"))
    giving.property_splits = [
        TransactionPropertySplit(property_id=workspace.old_house, amount=Decimal("50.00")),
        TransactionPropertySplit(property_id=workspace.new_house, amount=Decimal("50.00")),
        TransactionPropertySplit(property_id=third, amount=Decimal("50.00")),
    ]
    receiving = a_transaction(workspace, amount=Decimal("50.00"))
    receiving.property_splits = [
        TransactionPropertySplit(property_id=workspace.old_house, amount=Decimal("25.00")),
        TransactionPropertySplit(property_id=workspace.new_house, amount=Decimal("25.00")),
    ]
    async with workspace.sessions() as db, db.begin():
        db.add_all([giving, receiving])
    async with workspace.sessions() as db, db.begin():
        await db.execute(
            update(TransactionPropertySplit)
            .where(TransactionPropertySplit.id == giving.property_splits[2].id)
            .values(transaction_id=receiving.id)
        )
        await db.execute(update(Transaction).where(Transaction.id == giving.id).values(amount=Decimal("100.00")))
        await db.execute(update(Transaction).where(Transaction.id == receiving.id).values(amount=Decimal("100.00")))


@pytest.mark.asyncio
async def test_the_function_reads_the_parent_row_with_a_lock(workspace: Workspace) -> None:
    async with workspace.sessions() as db:
        definition = (await db.execute(
            text("SELECT pg_get_functiondef('check_split_transaction_consistent'::regproc)")
        )).scalar_one()
    assert "FOR NO KEY UPDATE" in definition


def _migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("splitconsist261201", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run_in_migration_context(connection: Connection, step: Callable[[], None]) -> None:
    with Operations.context(MigrationContext.configure(connection)):
        step()


@pytest.mark.asyncio
async def test_the_upgrade_refuses_when_a_split_row_already_breaks_the_rule(workspace: Workspace) -> None:
    migration = _migration()
    bad = a_transaction(workspace, property_id=workspace.old_house)
    bad.property_splits = an_even_split(workspace)
    async with workspace.sessions() as db:
        connection = await db.connection()
        # DDL is transactional on Postgres: take the triggers away, add the
        # bad row, then try the upgrade, and roll all of it back.
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        db.add(bad)
        await db.flush()
        with pytest.raises(RuntimeError, match=r"1 live split transaction\(s\) already break"):
            await connection.run_sync(_run_in_migration_context, migration.upgrade)
        await db.rollback()

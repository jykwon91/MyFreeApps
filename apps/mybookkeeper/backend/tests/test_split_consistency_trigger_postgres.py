"""The database refuses an inconsistent split transaction, on the real database.

The ``splitconsist261201`` migration adds deferred constraint triggers: a live
transaction with property shares must have no ``property_id``, not be personal
or a transfer, have two or more shares, and have shares adding up to its
amount. SQLite has no constraint triggers, so this needs Postgres: set
``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database migrated with
``alembic upgrade head``. Skipped otherwise. Rows are committed, so everything
is deleted again at the end.
"""
import asyncio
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
from sqlalchemy import delete, select, text, update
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


async def _lock_parent(db: AsyncSession, txn_id: uuid.UUID) -> None:
    """Hold the transaction row's lock (``FOR NO KEY UPDATE``) in this session until it ends."""
    await db.execute(select(Transaction.id).where(Transaction.id == txn_id).with_for_update(key_share=True))


async def _three_shares(ws: Workspace, third_house: uuid.UUID) -> tuple[uuid.UUID, list[uuid.UUID]]:
    """A $100.00 split of $40.00, $30.00 and $30.00, and the ids of its shares in that order."""
    txn = a_transaction(ws, amount=Decimal("100.00"))
    txn.property_splits = [
        TransactionPropertySplit(property_id=ws.old_house, amount=Decimal("40.00")),
        TransactionPropertySplit(property_id=ws.new_house, amount=Decimal("30.00")),
        TransactionPropertySplit(property_id=third_house, amount=Decimal("30.00")),
    ]
    async with ws.sessions() as db, db.begin():
        db.add(txn)
    return txn.id, [share.id for share in txn.property_splits]


@pytest.mark.asyncio
async def test_a_share_commit_waits_for_a_session_holding_the_parent_row(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as holder, workspace.sessions() as writer:
        await _lock_parent(holder, txn_id)
        shares = (await _loaded(writer, txn_id)).property_splits
        shares[0].amount, shares[1].amount = Decimal("70.25"), Decimal("50.25")
        await writer.flush()

        commit = asyncio.create_task(writer.commit())
        _, still_waiting = await asyncio.wait({commit}, timeout=1.0)
        assert still_waiting, "the share trigger should wait for the session holding the parent row"

        await holder.rollback()
        await asyncio.wait_for(commit, timeout=10)
    async with workspace.sessions() as db:
        amounts = sorted(share.amount for share in (await _loaded(db, txn_id)).property_splits)
        assert amounts == [Decimal("50.25"), Decimal("70.25")]


@pytest.mark.asyncio
async def test_replacing_shares_takes_the_parent_row_before_touching_any_share(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as holder, workspace.sessions() as writer:
        await _lock_parent(holder, txn_id)
        txn = await _loaded(writer, txn_id)

        async def replace_and_commit() -> None:
            await property_split_repo.replace_shares(
                writer, txn, [(workspace.old_house, Decimal("100.50")), (workspace.new_house, Decimal("20.00"))],
            )
            await writer.commit()

        replacing = asyncio.create_task(replace_and_commit())
        _, still_waiting = await asyncio.wait({replacing}, timeout=1.0)
        assert still_waiting, "replace_shares should queue on the parent row before it deletes or inserts a share"

        await holder.rollback()
        await asyncio.wait_for(replacing, timeout=10)
    async with workspace.sessions() as db:
        amounts = sorted(share.amount for share in (await _loaded(db, txn_id)).property_splits)
        assert amounts == [Decimal("20.00"), Decimal("100.50")]


@pytest.mark.asyncio
async def test_a_share_commit_is_checked_against_what_another_session_committed_first(workspace: Workspace) -> None:
    third = await _a_third_house(workspace)
    txn_id, (first, second, third_share) = await _three_shares(workspace, third)
    async with workspace.sessions() as sharer, workspace.sessions() as other:
        # Each change leaves the row valid as its own session sees it: one keeps two shares ($70.00 and
        # $30.00), the other keeps two ($40.00 and $30.00 of a $70.00 amount).
        await sharer.execute(delete(TransactionPropertySplit).where(TransactionPropertySplit.id == second))
        await sharer.execute(
            update(TransactionPropertySplit).where(TransactionPropertySplit.id == first).values(amount=Decimal("70.00"))
        )
        await other.execute(update(Transaction).where(Transaction.id == txn_id).values(amount=Decimal("70.00")))
        await other.execute(delete(TransactionPropertySplit).where(TransactionPropertySplit.id == third_share))
        await other.commit()

        # Together they leave one share, which the first session's commit sees and refuses.
        await _commit_refused(sharer, "fewer than two shares")


@pytest.mark.asyncio
async def test_deleting_a_property_with_shares_commits(workspace: Workspace) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as db, db.begin():
        await db.execute(delete(Property).where(Property.id == workspace.old_house))
    async with workspace.sessions() as db:
        shares = (await _loaded(db, txn_id)).property_splits
        assert sorted(str(share.property_id) for share in shares) == sorted([str(workspace.new_house), "None"])


@pytest.mark.asyncio
async def test_deleting_a_property_does_not_wait_for_the_transactions_it_is_split_across(
    workspace: Workspace,
) -> None:
    txn_id = await _commit_a_split(workspace)
    async with workspace.sessions() as holder, workspace.sessions() as deleter:
        # A session mid-update on the split row (a bank sync, a merge). Setting a share's property to NULL
        # cannot break the rule, so the delete must not queue behind it or take the row in its own order.
        await _lock_parent(holder, txn_id)
        await deleter.execute(delete(Property).where(Property.id == workspace.old_house))
        await asyncio.wait_for(deleter.commit(), timeout=10)
        await holder.rollback()


@pytest.mark.asyncio
async def test_a_row_without_shares_can_change_its_property(workspace: Workspace) -> None:
    plain = a_transaction(workspace, property_id=workspace.old_house)
    async with workspace.sessions() as db, db.begin():
        db.add(plain)
    async with workspace.sessions() as db, db.begin():
        (await _loaded(db, plain.id)).property_id = workspace.new_house
    async with workspace.sessions() as db:
        assert (await _loaded(db, plain.id)).property_id == workspace.new_house


@pytest.mark.asyncio
async def test_the_function_pins_its_search_path(workspace: Workspace) -> None:
    async with workspace.sessions() as db:
        settings = (await db.execute(
            text("SELECT proconfig FROM pg_proc WHERE proname = 'check_split_transaction_consistent'")
        )).scalar_one()
    assert settings == ["search_path=public, pg_catalog"]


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
        with pytest.raises(RuntimeError, match=rf"1 live split transaction\(s\) already break.*{bad.id}"):
            await connection.run_sync(_run_in_migration_context, migration.upgrade)
        await db.rollback()


@pytest.mark.asyncio
async def test_the_upgrade_names_at_most_twenty_of_the_rows_that_break_the_rule(workspace: Workspace) -> None:
    migration = _migration()
    broken = []
    for _ in range(22):
        txn = a_transaction(workspace, property_id=workspace.old_house)
        txn.property_splits = an_even_split(workspace)
        broken.append(txn)
    async with workspace.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        db.add_all(broken)
        await db.flush()
        with pytest.raises(RuntimeError, match=r"22 live split transaction\(s\) already break") as refused:
            await connection.run_sync(_run_in_migration_context, migration.upgrade)
        named = str(refused.value).split("them: ", 1)[1].split(", ")
        assert len(named) == 20
        assert set(named) <= {str(txn.id) for txn in broken}
        await db.rollback()


@pytest.mark.asyncio
async def test_a_downgrade_then_an_upgrade_restores_both_triggers_and_the_function(workspace: Workspace) -> None:
    migration = _migration()
    async with workspace.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        assert await _trigger_names(db) == []
        assert await _function_count(db) == 0
        await connection.run_sync(_run_in_migration_context, migration.upgrade)
        assert await _trigger_names(db) == ["trg_txn_split_consistent", "trg_txn_split_shares_consistent"]
        assert await _function_count(db) == 1
        await db.rollback()


async def _trigger_names(db: AsyncSession) -> list[str]:
    rows = await db.execute(text("SELECT tgname FROM pg_trigger WHERE tgname LIKE 'trg_txn_split%' ORDER BY tgname"))
    return [name for (name,) in rows.all()]


async def _function_count(db: AsyncSession) -> int:
    return (await db.execute(
        text("SELECT count(*) FROM pg_proc WHERE proname = 'check_split_transaction_consistent'")
    )).scalar_one()

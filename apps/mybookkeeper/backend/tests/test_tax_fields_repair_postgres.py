"""The tax-fields repair migration on the real database.

``test_tax_fields_repair_migration`` runs the migration on SQLite. This runs the
same histories on Postgres, where ``record_id`` is matched against the id cast
to text on ``ix_audit_table_record``, the side-effect window is an interval,
``classification`` is a native enum, rows have the split-consistency triggers
and ``chk_txn_personal_not_tax`` / ``chk_txn_transfer_not_tax`` hold personal
rows and transfers off.

Needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database
migrated with ``alembic upgrade head``. Skipped otherwise. The repair runs for
this test's workspace only, inside a transaction that is rolled back, so it
never reads, locks or changes another test's rows; the rows this test commits go
away with the workspace's organization.
"""
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from platform_shared.db.models.audit_log import AuditLog
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.properties.property import Property
from app.models.properties.property_classification import PropertyClassification
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from tests.tax_fields_repair_support import (
    LINE_7,
    at,
    audit,
    load_migration,
    refiled,
    run_repair_for,
    stale_row,
)
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    an_even_split,
    open_workspace,
    requires_postgres,
)

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


async def _fields(db: AsyncSession, *ids: uuid.UUID) -> dict[uuid.UUID, tuple[bool, str | None]]:
    rows = await db.execute(
        select(Transaction.id, Transaction.tax_relevant, Transaction.schedule_e_line).where(Transaction.id.in_(ids))
    )
    return {row.id: (row.tax_relevant, row.schedule_e_line) for row in rows}


async def _repair_entries(db: AsyncSession, *ids: uuid.UUID) -> int:
    return (await db.execute(
        select(func.count()).select_from(AuditLog).where(
            AuditLog.record_id.in_([str(i) for i in ids]), AuditLog.changed_by == load_migration().AUDIT_ACTOR,
        )
    )).scalar_one()


@pytest.mark.asyncio
async def test_the_repair_follows_the_audit_trail_on_postgres(workspace: Workspace) -> None:
    ws = workspace
    home = Property(
        id=uuid.uuid4(), organization_id=ws.org_id, user_id=ws.user_id, name="Owner's home",
        classification=PropertyClassification.PRIMARY_RESIDENCE,
    )
    refiled_row = stale_row(ws.org_id, ws.user_id)
    filed_property_only = stale_row(ws.org_id, ws.user_id, extraction_id=ws.extraction_id, property_id=ws.old_house)
    back_from_transfer = stale_row(ws.org_id, ws.user_id)
    turned_off = stale_row(ws.org_id, ws.user_id)
    off_by_a_move = stale_row(ws.org_id, ws.user_id)
    off_long_after_a_move = stale_row(ws.org_id, ws.user_id)
    off_in_the_refiling_edit = stale_row(ws.org_id, ws.user_id)
    on_the_home = stale_row(ws.org_id, ws.user_id, property_id=home.id, category="maintenance", tags=["maintenance"])
    business_on_the_home = stale_row(
        ws.org_id, ws.user_id, property_id=home.id, transaction_scope="business",
        category="utilities", tags=["utilities"],
    )
    personal = stale_row(ws.org_id, ws.user_id, transaction_scope="personal")
    transfer = stale_row(ws.org_id, ws.user_id, transaction_type="transfer", category="transfer")
    split = stale_row(ws.org_id, ws.user_id)
    split.property_splits = an_even_split(ws, split.amount)
    draft = TaxReturn(organization_id=ws.org_id, tax_year=2026, needs_recompute=False)
    filed = TaxReturn(organization_id=ws.org_id, tax_year=2025, status="filed", needs_recompute=False)
    other_year = TaxReturn(organization_id=ws.org_id, tax_year=2024, needs_recompute=False)
    rows = (
        refiled_row, filed_property_only, back_from_transfer, turned_off, off_by_a_move, off_long_after_a_move,
        off_in_the_refiling_edit, on_the_home, business_on_the_home, personal, transfer, split,
    )
    returns = (draft, filed, other_year)
    async with ws.sessions() as db, db.begin():
        db.add(home)
        await db.flush()
        db.add_all([*rows, *returns])
    ids = [row.id for row in rows]

    # audit_logs is append-only, so these histories exist only in the session that is
    # rolled back, along with the repair.
    async with ws.sessions() as db:
        await db.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
        db.add_all([
            refiled(refiled_row, changed_by=ws.user_id),
            audit(filed_property_only, "property_id", None, str(ws.old_house), at(10), ws.user_id),
            audit(back_from_transfer, "transaction_type", "expense", "transfer", at(5), ws.user_id),
            audit(back_from_transfer, "tax_relevant", "True", "False", at(5 + 1 / 60), ws.user_id),
            audit(back_from_transfer, "transaction_type", "transfer", "expense", at(20), ws.user_id),
            audit(back_from_transfer, "category", "transfer", "cleaning_expense", at(20), ws.user_id),
            refiled(turned_off, at(5), ws.user_id),
            audit(turned_off, "tax_relevant", "True", "False", at(10), ws.user_id),
            # Moved to personal (and back, with no trail), its False a second after the move.
            refiled(off_by_a_move, at(5), ws.user_id),
            audit(off_by_a_move, "transaction_scope", "rental", "personal", at(10), ws.user_id),
            audit(off_by_a_move, "tax_relevant", "True", "False", at(10 + 1 / 60), ws.user_id),
            refiled(off_long_after_a_move, at(5), ws.user_id),
            audit(off_long_after_a_move, "transaction_type", "expense", "transfer", at(10), ws.user_id),
            audit(off_long_after_a_move, "tax_relevant", "True", "False", at(10.5), ws.user_id),
            audit(off_in_the_refiling_edit, "tax_relevant", "True", "False", at(10), ws.user_id),
            refiled(off_in_the_refiling_edit, at(10 + 1 / 60), ws.user_id),
            refiled(on_the_home),
            refiled(business_on_the_home),
            refiled(personal, old_category="other_expense"),
            refiled(transfer, old_category="other_expense"),
            refiled(split),
        ])
        await db.flush()
        await run_repair_for(db, ws.org_id)
        during = await _fields(db, *ids)
        entries = await _repair_entries(db, *ids)
        await run_repair_for(db, ws.org_id)
        entries_after_second_run = await _repair_entries(db, *ids)
        flags = dict((await db.execute(
            select(TaxReturn.id, TaxReturn.needs_recompute).where(TaxReturn.id.in_([r.id for r in returns]))
        )).all())
        await db.rollback()

    assert during == {
        refiled_row.id: (True, LINE_7),
        filed_property_only.id: (False, None),
        back_from_transfer.id: (True, LINE_7),
        turned_off.id: (False, LINE_7),
        off_by_a_move.id: (True, LINE_7),
        off_long_after_a_move.id: (False, LINE_7),
        off_in_the_refiling_edit.id: (False, LINE_7),
        on_the_home.id: (False, LINE_7),
        business_on_the_home.id: (True, None),
        personal.id: (False, None),
        transfer.id: (False, None),
        split.id: (True, LINE_7),
    }
    # Two values on each of four rows, the line on four more, tax_relevant on one.
    assert entries == entries_after_second_run == 13
    # Only the year the repaired rows are in.
    assert flags == {draft.id: True, filed.id: False, other_year.id: False}
    async with ws.sessions() as db:
        assert set((await _fields(db, *ids)).values()) == {(False, None)}

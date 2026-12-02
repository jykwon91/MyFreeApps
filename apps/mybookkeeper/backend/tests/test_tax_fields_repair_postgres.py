"""The tax-fields repair migration on the real database.

``test_tax_fields_repair_migration`` runs the migration on SQLite. This runs its
``upgrade`` on Postgres, where ``record_id`` is text and ids are native UUIDs,
rows have the split-consistency triggers and ``chk_txn_personal_not_tax`` /
``chk_txn_transfer_not_tax`` hold personal rows and transfers off.

Needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database
migrated with ``alembic upgrade head``. Skipped otherwise. The migration is run
inside a transaction that is rolled back, so it never changes another test's
rows; the rows this test commits go away with the workspace's organization.
"""
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from platform_shared.db.models.audit_log import AuditLog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from tests.tax_fields_repair_support import LINE_7, run_repair, stale_row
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


@pytest.mark.asyncio
async def test_the_repair_runs_on_postgres_and_leaves_everything_else_alone(workspace: Workspace) -> None:
    ws = workspace
    repaired = stale_row(ws.org_id, ws.user_id)
    excluded = stale_row(ws.org_id, ws.user_id)
    personal = stale_row(ws.org_id, ws.user_id, transaction_scope="personal")
    transfer = stale_row(ws.org_id, ws.user_id, transaction_type="transfer", category="transfer")
    split = stale_row(ws.org_id, ws.user_id, amount=repaired.amount)
    split.property_splits = an_even_split(ws, split.amount)
    draft = TaxReturn(organization_id=ws.org_id, tax_year=2026, needs_recompute=False)
    filed = TaxReturn(organization_id=ws.org_id, tax_year=2025, status="filed", needs_recompute=False)
    rows = (repaired, excluded, personal, transfer, split)
    async with ws.sessions() as db, db.begin():
        db.add_all([*rows, draft, filed])

    # audit_logs is append-only, so the person's recorded exclusion exists only in the
    # session that is rolled back, along with the repair.
    async with ws.sessions() as db:
        db.add(AuditLog(
            table_name="transactions", record_id=str(excluded.id), operation="UPDATE",
            field_name="tax_relevant", new_value="False", changed_by=str(ws.user_id),
        ))
        await db.flush()
        await run_repair(db)
        during = await _fields(db, *(row.id for row in rows))
        flags = dict((await db.execute(
            select(TaxReturn.id, TaxReturn.needs_recompute).where(TaxReturn.id.in_([draft.id, filed.id]))
        )).all())
        await db.rollback()

    assert during == {
        repaired.id: (True, LINE_7),
        excluded.id: (False, LINE_7),
        personal.id: (False, None),
        transfer.id: (False, None),
        split.id: (True, LINE_7),
    }
    assert flags == {draft.id: True, filed.id: False}
    async with ws.sessions() as db:
        assert set((await _fields(db, *(row.id for row in rows))).values()) == {(False, None)}

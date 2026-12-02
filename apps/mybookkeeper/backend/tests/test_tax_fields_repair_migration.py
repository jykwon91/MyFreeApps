"""The migration that repairs the tax fields of rows filed under a category, run on rows.

The default suite builds its schema from the models, so the migration's upgrade and
downgrade are run here directly against that schema. ``test_tax_fields_repair_postgres``
runs the same rows on a real Postgres, and the migration was also run by hand there:
upgrade, downgrade, upgrade.
"""
import uuid
from datetime import datetime, timezone

import pytest
from platform_shared.db.models.audit_log import AuditLog
from sqlalchemy import inspect, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from tests.tax_fields_repair_support import LINE_7, load_migration, run_repair, stale_row


def _pk(instance: Transaction | TaxReturn) -> uuid.UUID:
    """The row's id without a reload: a committed instance is expired, and reading it would query."""
    identity = inspect(instance).identity
    assert identity is not None
    return identity[0]


async def _fields(db: AsyncSession, txn: Transaction) -> tuple[bool, str | None]:
    row = (await db.execute(
        select(Transaction.tax_relevant, Transaction.schedule_e_line).where(Transaction.id == _pk(txn))
    )).one()
    return row.tax_relevant, row.schedule_e_line


async def _needs_recompute(db: AsyncSession, tax_return: TaxReturn) -> bool:
    return (await db.execute(
        select(TaxReturn.needs_recompute).where(TaxReturn.id == _pk(tax_return))
    )).scalar_one()


def _audit(txn: Transaction, field: str, new_value: str | None, changed_by: str | None) -> AuditLog:
    return AuditLog(
        table_name="transactions", record_id=str(txn.id), operation="UPDATE",
        field_name=field, old_value=None, new_value=new_value, changed_by=changed_by,
    )


def test_the_migration_continues_the_revision_chain() -> None:
    module = load_migration()
    assert (module.down_revision, module.revision) == ("splitconsist261201", "taxfollowcat261201")


@pytest.mark.asyncio
async def test_a_row_a_person_filed_gets_both_fields_and_its_return_is_flagged(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    txn = stale_row(test_org.id, test_user.id)
    draft = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
    filed = TaxReturn(organization_id=test_org.id, tax_year=2025, status="filed", needs_recompute=False)
    db.add_all([txn, draft, filed])
    await db.commit()

    await run_repair(db)

    assert await _fields(db, txn) == (True, LINE_7)
    assert await _needs_recompute(db, draft) is True
    assert await _needs_recompute(db, filed) is False


@pytest.mark.asyncio
async def test_a_bank_row_a_rule_filed_is_repaired(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    txn = stale_row(test_org.id, test_user.id, filed_by_person_at=None)
    db.add(txn)
    await db.commit()

    await run_repair(db)

    assert await _fields(db, txn) == (True, LINE_7)


@pytest.mark.asyncio
async def test_a_pending_row_is_repaired_without_flagging_a_return(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    txn = stale_row(test_org.id, test_user.id, status="pending")
    draft = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
    db.add_all([txn, draft])
    await db.commit()

    await run_repair(db)

    assert await _fields(db, txn) == (True, LINE_7)
    assert await _needs_recompute(db, draft) is False


@pytest.mark.asyncio
async def test_a_missing_line_is_filled_when_tax_relevant_is_already_on(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    txn = stale_row(test_org.id, test_user.id, tax_relevant=True)
    db.add(txn)
    await db.commit()

    await run_repair(db)

    assert await _fields(db, txn) == (True, LINE_7)


@pytest.mark.asyncio
async def test_a_line_that_is_set_is_kept_even_when_it_is_not_the_categorys(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    txn = stale_row(test_org.id, test_user.id, schedule_e_line="line_19_other")
    db.add(txn)
    await db.commit()

    await run_repair(db)

    assert await _fields(db, txn) == (True, "line_19_other")


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "fields",
    [
        {"transaction_scope": "personal"},
        {"transaction_type": "transfer", "category": "transfer"},
        {"category": "uncategorized"},
        {"category": "mortgage_principal"},
        {"category": "security_deposit", "transaction_type": "income"},
        {"filed_by_person_at": None, "is_manual": True},
        {"filed_by_person_at": None, "extraction_id": uuid.uuid4()},
        {"deleted_at": datetime(2026, 7, 1, tzinfo=timezone.utc), "status": "duplicate"},
    ],
    ids=["personal", "transfer", "uncategorized", "principal", "deposit", "hand-entered", "document-read", "deleted"],
)
async def test_rows_that_are_not_stale_are_left_alone(
    db: AsyncSession, test_user: User, test_org: Organization, fields: dict[str, object],
) -> None:
    txn = stale_row(test_org.id, test_user.id, **fields)
    db.add(txn)
    await db.commit()

    await run_repair(db)

    assert await _fields(db, txn) == (False, None)


@pytest.mark.asyncio
async def test_a_persons_recorded_exclusion_is_left_for_them(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    excluded = stale_row(test_org.id, test_user.id)
    cleared = stale_row(test_org.id, test_user.id, tax_relevant=True)
    automatic = stale_row(test_org.id, test_user.id)
    db.add_all([
        excluded, cleared, automatic,
        _audit(excluded, "tax_relevant", "False", str(test_user.id)),
        _audit(cleared, "schedule_e_line", None, str(test_user.id)),
        _audit(automatic, "tax_relevant", "False", None),
    ])
    await db.commit()

    await run_repair(db)

    # The exclusion stands, but its missing line is not something the person chose.
    assert await _fields(db, excluded) == (False, LINE_7)
    assert await _fields(db, cleared) == (True, None)
    assert await _fields(db, automatic) == (True, LINE_7)


@pytest.mark.asyncio
async def test_a_second_run_changes_nothing_and_the_downgrade_does_nothing(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    txn = stale_row(test_org.id, test_user.id)
    draft = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
    db.add_all([txn, draft])
    await db.commit()
    await run_repair(db)
    assert await _needs_recompute(db, draft) is True
    draft.needs_recompute = False
    await db.commit()

    await run_repair(db)
    await run_repair(db, "downgrade")

    assert await _fields(db, txn) == (True, LINE_7)
    assert await _needs_recompute(db, draft) is False

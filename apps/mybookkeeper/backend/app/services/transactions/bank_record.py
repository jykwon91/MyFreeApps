"""Merge and "keep this one" never lose the bank's record of a payment.

The row that survives takes the bank identity (so the next sync or CSV import
finds it and adds nothing), the account, and the bank's amount and date,
whichever side was picked.
"""
import datetime as _dt
import uuid
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.bank_linked import is_bank_linked
from app.core.tax_year_after_date_change import tax_year_after_date_change
from app.models.transactions.transaction import Transaction
from app.repositories import transaction_repo


@dataclass(frozen=True)
class BankRecord:
    """What the bank said, read before a merge changes any row."""

    row: Transaction
    external_source: str
    external_id: str
    external_category: str | None
    is_pending: bool
    transaction_type: str
    account_id: uuid.UUID | None
    amount: Decimal
    transaction_date: _dt.date


def bank_record_of(survivor: Transaction, removed: list[Transaction]) -> BankRecord | None:
    """The survivor's own bank record, else that of the first removed row that has one."""
    for row in (survivor, *removed):
        if is_bank_linked(row.external_source, row.external_id):
            return BankRecord(
                row=row,
                external_source=row.external_source,
                external_id=row.external_id,
                external_category=row.external_category,
                is_pending=row.is_pending,
                transaction_type=row.transaction_type,
                account_id=row.account_id,
                amount=row.amount,
                transaction_date=row.transaction_date,
            )
    return None


def release_bank_identity(row: Transaction) -> None:
    """Take the bank id off a row being removed. It is unique per org, deleted
    rows included, so it leaves (and is flushed) before the kept row takes it."""
    row.external_source = None
    row.external_id = None


async def apply_bank_record(db: AsyncSession, survivor: Transaction, record: BankRecord) -> None:
    survivor.tax_year = tax_year_after_date_change(
        survivor.tax_year, survivor.transaction_date, record.transaction_date,
    )
    survivor.transaction_date = record.transaction_date
    survivor.amount = record.amount
    if record.row is survivor:
        return
    release_bank_identity(record.row)
    await transaction_repo.flush(db)
    survivor.external_source = record.external_source
    survivor.external_id = record.external_id
    survivor.external_category = record.external_category
    survivor.is_pending = record.is_pending
    if record.account_id is not None:
        survivor.account_id = record.account_id

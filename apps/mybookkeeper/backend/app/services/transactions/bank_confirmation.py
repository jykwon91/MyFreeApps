"""What the bank reporting a payment does for the row an email or document brought in.

Money read from an email counts nowhere until a person or the bank confirms it,
and money the bank reported never stops counting because its row was folded into
one still waiting. Shared by the bank sync and "keep this one".
"""
from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tags import TRANSACTION_TYPE_EXPENSE
from app.core.tax_total_inputs import tax_total_inputs
from app.core.transaction_statuses import COUNTED_STATUS, REVIEWABLE_STATUSES, UNVERIFIED_STATUS
from app.models.transactions.transaction import Transaction
from app.repositories.tax import tax_return_repo
from app.services.transactions.attribution_service import confirm_income_by_bank
from app.services.transactions.bank_payer_name_parser import parse_payer_name


def count_expense_by_bank(txn: Transaction, *, bank_row_counted: bool = False) -> None:
    """Count a bank-confirmed expense. One held for a reason other than being
    unverified stays held, unless a counted bank row was folded into it."""
    if txn.transaction_type != TRANSACTION_TYPE_EXPENSE:
        return
    if txn.status == UNVERIFIED_STATUS or (bank_row_counted and txn.status in REVIEWABLE_STATUSES):
        txn.status = COUNTED_STATUS


async def confirm_by_bank(
    db: AsyncSession, row: Transaction, bank_texts: Sequence[str | None], *, bank_row_counted: bool = False,
) -> None:
    """``row`` was just tied to a bank row that says ``bank_texts``, and which was
    itself counted until it was folded into ``row`` if ``bank_row_counted``."""
    old_tax_inputs = tax_total_inputs(row)
    count_expense_by_bank(row, bank_row_counted=bank_row_counted)
    await tax_return_repo.flag_unfiled_if_totals_moved(db, row, old_tax_inputs)
    await confirm_income_by_bank(
        db, txn=row, organization_id=row.organization_id,
        bank_payer=next((payer for payer in map(parse_payer_name, bank_texts) if payer), None),
        bank_row_counted=bank_row_counted,
    )

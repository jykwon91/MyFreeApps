"""A leg turned into a transfer sheds its property split.

A transfer is never filed under a property, so a bank row someone had split
across properties carries no shares once it is paired into a transfer.
"""
import uuid
from datetime import date
from decimal import Decimal

from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.services.transactions.transfer_merge import merge_into_transfer


def test_the_kept_leg_loses_its_shares() -> None:
    leg = Transaction(
        id=uuid.uuid4(), organization_id=uuid.uuid4(), user_id=uuid.uuid4(), account_id=uuid.uuid4(),
        transaction_date=date(2026, 11, 6), tax_year=2026, amount=Decimal("680.00"),
        transaction_type="expense", category="uncategorized", status="approved", tags=[],
    )
    leg.property_splits = [
        TransactionPropertySplit(property_id=uuid.uuid4(), amount=Decimal("340.00")),
        TransactionPropertySplit(property_id=uuid.uuid4(), amount=Decimal("340.00")),
    ]

    merge_into_transfer(leg, other_account_id=uuid.uuid4(), other_date=date(2026, 11, 6))

    assert leg.transaction_type == "transfer"
    assert leg.property_splits == []

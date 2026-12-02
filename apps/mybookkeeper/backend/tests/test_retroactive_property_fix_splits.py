"""A property correction never rewrites a split row.

A split is a deliberate allocation across properties — made by a person, or by a
payee rule they set up. A one-property guess learned from correcting a single
row must not replace it, and must never leave a row with both a property and its
shares. Whether or not the split row carries ``filed_by_person_at``.
"""
import uuid
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from app.services.classification import rule_learning_service

ONE, TWO, NEW = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()


def _lawn(org: Organization, user: User, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": user.id,
        "transaction_date": date(2026, 6, 15), "tax_year": 2026, "vendor": "Acme Lawn",
        "address": "12 Main St", "amount": Decimal("100.00"), "transaction_type": "expense",
        "category": "maintenance", "status": "approved", "tax_relevant": True,
    }
    values.update(fields)
    return Transaction(**values)


def _split_lawn(org: Organization, user: User, **fields: object) -> Transaction:
    txn = _lawn(org, user, **fields)
    txn.property_splits = [
        TransactionPropertySplit(property_id=ONE, amount=Decimal("50.00")),
        TransactionPropertySplit(property_id=TWO, amount=Decimal("50.00")),
    ]
    return txn


async def _fix(db: AsyncSession, org: Organization, corrected: Transaction) -> int:
    return await rule_learning_service._retroactive_property_fix(
        db, org.id, "Acme Lawn", "12 Main St", NEW, corrected.id,
    )


class TestSplitRowsAreLeftAlone:
    @pytest.mark.asyncio
    async def test_a_split_row_keeps_its_shares_and_gains_no_property(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        corrected = _lawn(test_org, test_user, property_id=NEW)
        split = _split_lawn(test_org, test_user)
        db.add_all([corrected, split])
        await db.flush()

        count = await _fix(db, test_org, corrected)

        assert count == 0
        assert split.property_id is None
        assert {share.property_id for share in split.property_splits} == {ONE, TWO}

    @pytest.mark.asyncio
    async def test_other_rows_for_the_payee_are_still_corrected(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        corrected = _lawn(test_org, test_user, property_id=NEW)
        split = _split_lawn(test_org, test_user)
        plain = _lawn(test_org, test_user, property_id=ONE)
        db.add_all([corrected, split, plain])
        await db.flush()

        count = await _fix(db, test_org, corrected)

        assert count == 1
        assert plain.property_id == NEW
        assert split.property_id is None
        assert len(split.property_splits) == 2

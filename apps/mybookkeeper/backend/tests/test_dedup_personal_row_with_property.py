"""A document naming a property must not be filed onto a personal row.

Most personal rows are personal only by their bank account's default; a
person-filed personal row is a decision the dedup must not overwrite.
"""
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.services.extraction.dedup_service import evaluate_dedup


@pytest_asyncio.fixture()
async def user(db: AsyncSession) -> User:
    user = User(
        id=uuid.uuid4(), email="dedup-personal@example.com", hashed_password="fakehash",
        is_active=True, is_superuser=False, is_verified=True,
    )
    db.add(user)
    await db.commit()
    return user


@pytest_asyncio.fixture()
async def org(db: AsyncSession, user: User) -> Organization:
    org = Organization(id=uuid.uuid4(), name="Test Org", created_by=user.id)
    db.add(org)
    await db.commit()
    return org


@pytest_asyncio.fixture()
async def prop(db: AsyncSession, org: Organization, user: User) -> Property:
    prop = Property(id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name="Elm St")
    db.add(prop)
    await db.commit()
    return prop


async def _personal_row(
    db: AsyncSession, org: Organization, user: User, *, filed_by_person: bool,
) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, vendor="Costco",
        transaction_date=date(2025, 6, 15), tax_year=2025, amount=Decimal("80.00"),
        transaction_type="expense", category="uncategorized", status="approved",
        transaction_scope="personal", tax_relevant=False,
        filed_by_person_at=datetime(2025, 6, 16, tzinfo=timezone.utc) if filed_by_person else None,
    )
    db.add(txn)
    await db.commit()
    return txn


async def _evaluate(db: AsyncSession, org: Organization, property_id: uuid.UUID | None):
    return await evaluate_dedup(
        db, organization_id=org.id, vendor="Home Depot",
        doc_date=datetime(2025, 6, 15, tzinfo=timezone.utc), amount=Decimal("80.00"),
        line_items=None, property_id=property_id,
    )


class TestPersonFiledPersonalRow:
    @pytest.mark.asyncio
    async def test_a_document_with_a_property_goes_to_review(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        row = await _personal_row(db, org, user, filed_by_person=True)
        result = await _evaluate(db, org, prop.id)
        assert result.action == "review"
        assert result.existing_transaction is not None
        assert result.existing_transaction.id == row.id
        assert "personal" in result.reason

    @pytest.mark.asyncio
    async def test_a_document_without_a_property_is_not_sent_to_review_for_it(
        self, db: AsyncSession, org: Organization, user: User,
    ) -> None:
        await _personal_row(db, org, user, filed_by_person=True)
        result = await _evaluate(db, org, None)
        assert "you filed" not in result.reason


class TestDefaultPersonalRow:
    @pytest.mark.asyncio
    async def test_the_personal_filing_rule_does_not_apply(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        await _personal_row(db, org, user, filed_by_person=False)
        result = await _evaluate(db, org, prop.id)
        assert "you filed" not in result.reason

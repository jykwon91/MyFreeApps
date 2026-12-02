"""A document naming a property must not be filed onto a personal row.

Most personal rows are personal only by their bank account's default; a
person-filed personal row is a decision the dedup must not overwrite. A
business row stays business when a better source replaces it.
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
from app.services.extraction.dedup_resolution_service import resolve_and_link
from app.services.extraction.dedup_service import DedupDecision, evaluate_dedup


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


async def _row(
    db: AsyncSession, org: Organization, user: User, *, scope: str = "personal", filed_by_person: bool = False,
) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, vendor="Costco",
        transaction_date=date(2025, 6, 15), tax_year=2025, amount=Decimal("80.00"),
        transaction_type="expense", category="uncategorized", status="approved",
        transaction_scope=scope, tax_relevant=False,
        filed_by_person_at=datetime(2025, 6, 16, tzinfo=timezone.utc) if filed_by_person else None,
    )
    db.add(txn)
    await db.commit()
    return txn


async def _evaluate(
    db: AsyncSession, org: Organization, property_id: uuid.UUID | None, *,
    vendor: str = "Home Depot", document_type: str | None = None,
) -> DedupDecision:
    return await evaluate_dedup(
        db, organization_id=org.id, vendor=vendor,
        doc_date=datetime(2025, 6, 15, tzinfo=timezone.utc), amount=Decimal("80.00"),
        line_items=None, property_id=property_id, new_document_type=document_type,
    )


async def _resolve(db: AsyncSession, org: Organization, user: User, decision: DedupDecision, prop: Property) -> Transaction:
    new = Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, vendor="Home Depot",
        transaction_date=date(2025, 6, 15), tax_year=2025, amount=Decimal("80.00"),
        transaction_type="expense", category="maintenance", status="approved",
        property_id=prop.id, tax_relevant=True, schedule_e_line="line_7_cleaning_maintenance",
    )
    saved = await resolve_and_link(db, decision, new, uuid.uuid4())
    assert saved is not None
    await db.flush()
    return saved


class TestSameVendorAndDate:
    @pytest.mark.asyncio
    async def test_person_filed_personal_row_with_a_property_goes_to_review(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        row = await _row(db, org, user, filed_by_person=True)
        decision = await _evaluate(db, org, prop.id, vendor="Costco")
        assert decision.action == "review"
        assert decision.existing_transaction is not None
        assert decision.existing_transaction.id == row.id

    @pytest.mark.asyncio
    async def test_default_personal_row_with_a_property_is_still_a_skip(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        await _row(db, org, user)
        assert (await _evaluate(db, org, prop.id, vendor="Costco")).action == "skip"

    @pytest.mark.asyncio
    async def test_person_filed_personal_row_without_a_property_is_still_a_skip(
        self, db: AsyncSession, org: Organization, user: User,
    ) -> None:
        await _row(db, org, user, filed_by_person=True)
        assert (await _evaluate(db, org, None, vendor="Costco")).action == "skip"


class TestReceiptOverABankRow:
    """A receipt outranks a bank row, so it replaces it unless a person filed the row."""

    @pytest.mark.asyncio
    async def test_person_filed_personal_row_goes_to_review(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        await _row(db, org, user, filed_by_person=True)
        assert (await _evaluate(db, org, prop.id, document_type="receipt")).action == "review"

    @pytest.mark.asyncio
    async def test_default_personal_row_is_replaced_by_a_rental_row_with_the_property(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        old = await _row(db, org, user)
        decision = await _evaluate(db, org, prop.id, document_type="receipt")
        assert decision.action == "replace"

        saved = await _resolve(db, org, user, decision, prop)

        assert (saved.transaction_scope, saved.property_id, saved.tax_relevant) == ("rental", prop.id, True)
        assert old.deleted_at is not None

    @pytest.mark.asyncio
    async def test_default_business_row_stays_business(
        self, db: AsyncSession, org: Organization, user: User, prop: Property,
    ) -> None:
        await _row(db, org, user, scope="business")
        decision = await _evaluate(db, org, prop.id, document_type="receipt")
        assert decision.action == "replace"

        saved = await _resolve(db, org, user, decision, prop)

        assert saved.transaction_scope == "business"

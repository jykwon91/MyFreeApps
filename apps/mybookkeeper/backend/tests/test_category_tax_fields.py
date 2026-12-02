"""A row's ``tax_relevant`` and ``schedule_e_line`` follow its category, whoever changes it.

Repro behind these tests: a bank row arrives ``uncategorized`` (not tax-relevant,
no Schedule E line). A person files it as ``cleaning_expense`` in the editor, which
sends only the changed field. The category and the line moved but ``tax_relevant``
stayed off, so the approved expense silently dropped out of the Schedule E totals,
which sum only tax-relevant rows.
"""
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import schedule_e_line_for_category, tax_relevant_for_category
from app.core.category_tax_field_constants import SCHEDULE_E_LINE_FIELD, TAX_RELEVANT_FIELD
from app.core.context import RequestContext
from app.core.tags import CATEGORY_TO_SCHEDULE_E, transaction_type_for_category
from app.models.organization.organization import Organization
from app.models.properties.property import Property, PropertyType
from app.models.properties.property_classification import PropertyClassification
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import transaction_repo
from app.repositories.classification import classification_rule_repo
from app.schemas.classification.rule_filing import RuleFiling
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.classification import rule_actions, rule_learning_service
from app.services.extraction.dedup_category_carry import carry_category
from app.services.transactions import duplicate_service, transaction_service
from app.services.transactions.category_tax_fields import refile_tax_fields
from tests.document_extraction_support import add_document, process_with_reading

PERSON_FILED_AT = datetime(2026, 6, 1, tzinfo=timezone.utc)
LINE_7 = "line_7_cleaning_maintenance"
HOME = PropertyClassification.PRIMARY_RESIDENCE
SECOND_HOME = PropertyClassification.SECOND_HOME
INVESTMENT = PropertyClassification.INVESTMENT


def _ctx(org: Organization, user: User) -> RequestContext:
    return RequestContext(organization_id=org.id, user_id=user.id, org_role="owner")


def _row(org: Organization, user: User, **fields: object) -> Transaction:
    """An approved bank row that arrived uncategorized; ``fields`` override any column."""
    category = str(fields.get("category", "uncategorized"))
    values: dict[str, object] = {
        "id": uuid.uuid4(),
        "organization_id": org.id,
        "user_id": user.id,
        "transaction_date": date(2026, 6, 15),
        "tax_year": 2026,
        "vendor": "Acme Cleaners",
        "amount": Decimal("100.00"),
        "transaction_type": transaction_type_for_category(category),
        "category": category,
        "tags": [category],
        "schedule_e_line": None,
        "tax_relevant": False,
        "status": "approved",
    }
    values.update(fields)
    return Transaction(**values)


def _patched(db: AsyncSession, module: str):
    @asynccontextmanager
    async def _fake():
        yield db

    return (
        patch(f"{module}.AsyncSessionLocal", _fake),
        patch(f"{module}.unit_of_work", _fake),
    )


async def _patch_row(
    db: AsyncSession, org: Organization, user: User, txn: Transaction, updates: dict,
) -> Transaction:
    first, second = _patched(db, "app.services.transactions.transaction_service")
    with first, second, patch.object(rule_learning_service, "record_event", AsyncMock()):
        result = await transaction_service.update_transaction(_ctx(org, user), txn.id, updates)
    assert result is not None
    return result[0]


async def _seed(db: AsyncSession, *rows: Transaction | Property) -> None:
    db.add_all(rows)
    await db.commit()


def _house(org: Organization, user: User, classification: PropertyClassification) -> Property:
    return Property(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=f"{classification.value} house",
        address="1 Main St", classification=classification,
        type=PropertyType.SHORT_TERM if classification is INVESTMENT else None,
    )


@pytest.mark.parametrize(
    "category,scope,classification,expected",
    [
        ("cleaning_expense", "rental", None, True),
        ("rental_revenue", "business", None, True),
        ("maintenance", None, None, True),
        ("uncategorized", "rental", None, False),
        ("transfer", "rental", None, False),
        ("cleaning_expense", "personal", None, False),
        ("mortgage_principal", "rental", None, False),
        ("security_deposit", "rental", None, False),
        ("maintenance", "rental", INVESTMENT, True),
        ("maintenance", "rental", HOME, False),
        ("utilities", "rental", SECOND_HOME, False),
        ("mortgage_interest", "rental", HOME, True),
        ("taxes", "rental", SECOND_HOME, True),
        ("rental_revenue", "rental", HOME, True),
        ("utilities", "business", HOME, True),
        ("maintenance", "rental", PropertyClassification.UNCLASSIFIED, True),
    ],
)
def test_tax_relevant_for_category(
    category: str, scope: str | None, classification: PropertyClassification | None, expected: bool,
) -> None:
    assert tax_relevant_for_category(category, scope, classification) is expected


@pytest.mark.parametrize(
    "category,scope,expected",
    [
        ("cleaning_expense", "rental", LINE_7),
        ("cleaning_expense", None, LINE_7),
        ("cleaning_expense", "business", None),
        ("cleaning_expense", "personal", None),
        ("mortgage_principal", "rental", None),
    ],
)
def test_schedule_e_line_for_category(category: str, scope: str | None, expected: str | None) -> None:
    assert schedule_e_line_for_category(category, scope) == expected


class TestRefileTaxFields:
    def test_both_fields_follow_the_new_category(self) -> None:
        row = Transaction(
            category="cleaning_expense", transaction_scope="rental", tax_relevant=False, schedule_e_line=None,
        )
        refile_tax_fields(row, old_category="uncategorized", property_classification=None)
        assert (row.tax_relevant, row.schedule_e_line) == (True, LINE_7)

    def test_values_named_as_chosen_are_left_alone(self) -> None:
        row = Transaction(
            category="cleaning_expense", transaction_scope="rental", tax_relevant=False, schedule_e_line="line_19_other",
        )
        refile_tax_fields(
            row, old_category="uncategorized", property_classification=None,
            chosen=[TAX_RELEVANT_FIELD, SCHEDULE_E_LINE_FIELD],
        )
        assert (row.tax_relevant, row.schedule_e_line) == (False, "line_19_other")

    def test_a_line_someone_chose_survives_a_category_change(self) -> None:
        row = Transaction(
            category="maintenance", transaction_scope="rental", tax_relevant=True, schedule_e_line="line_14_repairs",
        )
        refile_tax_fields(row, old_category="cleaning_expense", property_classification=None)
        assert row.schedule_e_line == "line_14_repairs"

    def test_a_row_that_was_personal_takes_the_categorys_own_line(self) -> None:
        row = Transaction(
            category="cleaning_expense", transaction_scope="rental", tax_relevant=False, schedule_e_line=None,
        )
        refile_tax_fields(row, old_category="cleaning_expense", property_classification=None, was_personal=True)
        assert (row.tax_relevant, row.schedule_e_line) == (True, LINE_7)

    def test_a_personal_row_stays_off(self) -> None:
        row = Transaction(
            category="cleaning_expense", transaction_scope="personal", tax_relevant=False, schedule_e_line=None,
        )
        refile_tax_fields(row, old_category="uncategorized", property_classification=None)
        assert row.tax_relevant is False

    def test_a_business_row_gets_no_schedule_e_line(self) -> None:
        row = Transaction(
            category="cleaning_expense", transaction_scope="business", tax_relevant=False, schedule_e_line=None,
        )
        refile_tax_fields(row, old_category="uncategorized", property_classification=None)
        assert (row.tax_relevant, row.schedule_e_line) == (True, None)

    def test_an_expense_on_the_owners_home_is_not_tax_relevant(self) -> None:
        row = Transaction(
            category="cleaning_expense", transaction_scope="rental", tax_relevant=True, schedule_e_line=None,
        )
        refile_tax_fields(row, old_category="uncategorized", property_classification=HOME)
        assert row.tax_relevant is False


class TestPatchCategory:
    @pytest.mark.asyncio
    async def test_filing_a_bank_row_puts_it_in_the_schedule_e_totals(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        house = Property(
            id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
            name="Duplex", address="1 Main St", type=PropertyType.SHORT_TERM,
        )
        db.add(house)
        txn = _row(test_org, test_user, property_id=house.id)
        draft = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
        filed = TaxReturn(organization_id=test_org.id, tax_year=2025, status="filed", needs_recompute=False)
        await _seed(db, txn, draft, filed)

        updated = await _patch_row(db, test_org, test_user, txn, {"category": "cleaning_expense"})

        assert (updated.tax_relevant, updated.schedule_e_line) == (True, LINE_7)
        totals = await transaction_repo.sum_schedule_e_by_property_line(db, test_org.id, 2026)
        assert [(row.property_id, row.schedule_e_line, row.total) for row in totals] == [
            (house.id, LINE_7, Decimal("100.00")),
        ]
        await db.refresh(draft)
        await db.refresh(filed)
        assert (draft.needs_recompute, filed.needs_recompute) == (True, False)

    @pytest.mark.asyncio
    async def test_an_explicit_tax_relevant_in_the_same_edit_wins(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user)
        await _seed(db, txn)

        updated = await _patch_row(
            db, test_org, test_user, txn, {"category": "cleaning_expense", "tax_relevant": False},
        )

        assert updated.category == "cleaning_expense"
        assert updated.tax_relevant is False
        assert updated.schedule_e_line == LINE_7

    @pytest.mark.asyncio
    async def test_an_explicit_line_wins_and_tax_relevant_still_follows(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user)
        await _seed(db, txn)

        updated = await _patch_row(
            db, test_org, test_user, txn, {"category": "cleaning_expense", "schedule_e_line": "line_19_other"},
        )

        assert (updated.tax_relevant, updated.schedule_e_line) == (True, "line_19_other")

    @pytest.mark.asyncio
    async def test_refiling_as_uncategorized_turns_both_off(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"category": "uncategorized"})

        assert (updated.tax_relevant, updated.schedule_e_line) == (False, None)

    @pytest.mark.asyncio
    async def test_a_personal_row_stays_out_of_the_totals(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, transaction_scope="personal")
        await _seed(db, txn)

        updated = await _patch_row(
            db, test_org, test_user, txn, {"category": "cleaning_expense", "tax_relevant": True},
        )

        assert (updated.tax_relevant, updated.schedule_e_line) == (False, None)

    @pytest.mark.asyncio
    async def test_a_transfer_stays_out_of_the_totals(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, txn)

        updated = await _patch_row(
            db, test_org, test_user, txn, {"category": "transfer", "transaction_type": "transfer"},
        )

        assert (updated.tax_relevant, updated.schedule_e_line) == (False, None)

    @pytest.mark.asyncio
    async def test_moving_a_row_out_of_personal_files_its_tax_fields(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", transaction_scope="personal")
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": "rental"})

        assert (updated.tax_relevant, updated.schedule_e_line) == (True, LINE_7)

    @pytest.mark.asyncio
    async def test_an_edit_that_leaves_the_category_alone_keeps_a_deliberate_exclusion(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=False, schedule_e_line=LINE_7)
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"description": "Deep clean"})

        assert updated.tax_relevant is False

    @pytest.mark.asyncio
    @pytest.mark.parametrize("category,expected", [("maintenance", False), ("mortgage_interest", True)])
    async def test_on_the_owners_home_only_schedule_a_expenses_are_tax_relevant(
        self, db: AsyncSession, test_user: User, test_org: Organization, category: str, expected: bool,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        txn = _row(test_org, test_user, property_id=home.id)
        await _seed(db, home, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"category": category})

        assert updated.tax_relevant is expected

    @pytest.mark.asyncio
    async def test_the_property_chosen_in_the_same_edit_decides(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, SECOND_HOME)
        txn = _row(test_org, test_user)
        await _seed(db, home, txn)

        updated = await _patch_row(
            db, test_org, test_user, txn, {"category": "maintenance", "property_id": home.id},
        )

        assert (updated.property_id, updated.tax_relevant) == (home.id, False)


class TestPayeeRuleOnTheOwnersHome:
    @pytest.mark.asyncio
    async def test_a_rule_that_files_a_row_under_a_home_leaves_an_expense_off(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        txn = _row(test_org, test_user)
        await _seed(db, home, txn)
        rule = await classification_rule_repo.upsert_rule(
            db, organization_id=test_org.id, match_type="vendor", pattern="Acme Cleaners", category="maintenance",
            created_by=test_user.id, source="manual", property_id=home.id,
            filing=RuleFiling(transaction_scope="rental", split_property_ids=[]),
        )

        classifications = await rule_actions.landing_classifications(db, rule, [txn])
        assert await rule_actions.file_by_rule(db, txn, rule, classifications) is True

        assert (txn.category, txn.property_id, txn.tax_relevant) == ("maintenance", home.id, False)


class TestRetroactiveCorrection:
    @pytest.mark.asyncio
    async def test_the_vendors_other_rows_are_filed_with_their_tax_fields(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        bank_rows = [_row(test_org, test_user) for _ in range(2)]
        personal = _row(test_org, test_user, transaction_scope="personal")
        await _seed(db, corrected, *bank_rows, personal)

        with patch.object(rule_learning_service, "record_event", AsyncMock()):
            count = await rule_learning_service.learn_from_correction(
                db, organization_id=test_org.id, user_id=test_user.id,
                transaction=corrected, old_category="uncategorized",
            )

        assert count == 2
        for row in bank_rows:
            await db.refresh(row)
            assert (row.category, row.tax_relevant, row.schedule_e_line) == ("cleaning_expense", True, LINE_7)
        await db.refresh(personal)
        assert (personal.category, personal.tax_relevant, personal.schedule_e_line) == ("uncategorized", False, None)

    @pytest.mark.asyncio
    async def test_a_row_on_the_owners_home_is_filed_but_stays_off(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        corrected = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        on_the_home = _row(test_org, test_user, property_id=home.id)
        await _seed(db, home, corrected, on_the_home)

        with patch.object(rule_learning_service, "record_event", AsyncMock()):
            count = await rule_learning_service.learn_from_correction(
                db, organization_id=test_org.id, user_id=test_user.id,
                transaction=corrected, old_category="uncategorized",
            )

        assert count == 1
        await db.flush()
        await db.refresh(on_the_home)
        assert (on_the_home.category, on_the_home.tax_relevant) == ("cleaning_expense", False)


class TestMerge:
    @pytest.mark.asyncio
    async def test_a_survivor_that_takes_the_other_rows_category_carries_its_tax_fields(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _row(test_org, test_user)
        email = _row(
            test_org, test_user, category="cleaning_expense", tax_relevant=False, schedule_e_line=LINE_7,
        )
        await _seed(db, bank, email)

        first, second = _patched(db, "app.services.transactions.duplicate_service")
        with first, second:
            survivor = await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), bank.id, email.id, bank.id, DuplicateMergeOverrides(),
            )

        # The email copy's own values for that category, which a person or its reading chose.
        assert (survivor.category, survivor.tax_relevant, survivor.schedule_e_line) == (
            "cleaning_expense", False, LINE_7,
        )

    @pytest.mark.asyncio
    async def test_picking_the_uncategorized_side_turns_the_tax_fields_off(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        filed = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        bank = _row(test_org, test_user)
        await _seed(db, filed, bank)

        first, second = _patched(db, "app.services.transactions.duplicate_service")
        with first, second:
            survivor = await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), filed.id, bank.id, filed.id,
                DuplicateMergeOverrides(category=DuplicateMergeFieldSource.b),
            )

        assert (survivor.category, survivor.tax_relevant, survivor.schedule_e_line) == ("uncategorized", False, None)


class TestDedupReplace:
    @pytest.mark.parametrize("tax_relevant", [True, False])
    def test_a_category_a_person_chose_brings_its_own_tax_relevant_with_it(self, tax_relevant: bool) -> None:
        old = Transaction(
            category="cleaning_expense", transaction_type="expense", tax_relevant=tax_relevant,
            schedule_e_line=None, filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=not tax_relevant,
            schedule_e_line=None, transaction_scope=None,
        )
        carry_category(old, new, property_classification=None)
        assert (new.category, new.tax_relevant, new.schedule_e_line) == ("cleaning_expense", tax_relevant, LINE_7)

    def test_a_business_row_that_takes_a_persons_category_gets_no_schedule_e_line(self) -> None:
        old = Transaction(
            category="cleaning_expense", transaction_type="expense", tax_relevant=True,
            schedule_e_line=None, filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=False,
            schedule_e_line=None, transaction_scope="business",
        )
        carry_category(old, new, property_classification=None)
        assert (new.category, new.tax_relevant, new.schedule_e_line) == ("cleaning_expense", True, None)

    def test_a_category_that_does_not_move_leaves_the_documents_tax_relevant(self) -> None:
        old = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=True,
            schedule_e_line=CATEGORY_TO_SCHEDULE_E["maintenance"], filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=False,
            schedule_e_line=CATEGORY_TO_SCHEDULE_E["maintenance"], transaction_scope="rental",
        )
        carry_category(old, new, property_classification=None)
        assert new.tax_relevant is False


class TestPayeeRuleOnADocument:
    READING = {
        "data": [{
            "vendor": "Acme Cleaners", "date": "2026-06-15", "amount": "100.00", "description": "Deep clean",
            "category": "uncategorized", "tags": ["uncategorized"], "tax_relevant": False,
            "confidence": "high", "document_type": "invoice",
        }],
        "tokens": 500,
    }

    @pytest.mark.asyncio
    async def test_a_rule_that_categorizes_a_document_row_files_its_tax_fields(self, db: AsyncSession) -> None:
        doc, owner = await add_document(db, "extracting")
        await classification_rule_repo.upsert_rule(
            db, organization_id=owner.organization_id, match_type="vendor", pattern="Acme Cleaners",
            category="cleaning_expense", created_by=owner.user_id, source="manual",
        )
        await db.commit()

        await process_with_reading(db, doc.id, extraction=self.READING)

        txn = (await db.execute(select(Transaction).where(Transaction.organization_id == owner.organization_id))).scalar_one()
        assert (txn.category, txn.tax_relevant, txn.schedule_e_line) == ("cleaning_expense", True, LINE_7)

    @pytest.mark.asyncio
    async def test_a_rule_that_files_a_document_row_under_the_owners_home_leaves_it_off(
        self, db: AsyncSession,
    ) -> None:
        doc, owner = await add_document(db, "extracting")
        home = Property(
            id=uuid.uuid4(), organization_id=owner.organization_id, user_id=owner.user_id, name="Home",
            classification=HOME,
        )
        db.add(home)
        await db.flush()
        await classification_rule_repo.upsert_rule(
            db, organization_id=owner.organization_id, match_type="vendor", pattern="Acme Cleaners",
            category="cleaning_expense", created_by=owner.user_id, source="manual", property_id=home.id,
        )
        await db.commit()

        await process_with_reading(db, doc.id, extraction=self.READING)

        txn = (await db.execute(select(Transaction).where(Transaction.organization_id == owner.organization_id))).scalar_one()
        assert (txn.category, txn.property_id, txn.tax_relevant) == ("cleaning_expense", home.id, False)

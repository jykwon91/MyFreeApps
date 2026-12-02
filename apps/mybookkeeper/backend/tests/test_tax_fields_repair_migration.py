"""The migration that repairs the tax fields of rows refiled under a new category, run on rows.

A row is repaired only when the audit log shows its category changed after it
was created (or it left personal). Everything else still has the tax fields its
document reading, bank import or person gave it. The default suite builds its
schema from the models, so the migration's upgrade and downgrade run here
directly against that schema; ``test_tax_fields_repair_postgres`` runs the same
histories on a real Postgres.
"""
import uuid
from datetime import datetime, timezone

import pytest
from platform_shared.db.models.audit_log import AuditLog
from sqlalchemy import inspect, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.properties.property import Property, PropertyType
from app.models.properties.property_classification import PropertyClassification
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from tests.tax_fields_repair_support import (
    LINE_7,
    at,
    audit,
    load_migration,
    refiled,
    run_repair,
    stale_row,
)

MARKER = load_migration().AUDIT_ACTOR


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


async def _repair_trail(db: AsyncSession, txn: Transaction) -> list[tuple[str | None, str | None, str | None]]:
    rows = await db.execute(
        select(AuditLog.field_name, AuditLog.old_value, AuditLog.new_value)
        .where(AuditLog.record_id == str(_pk(txn)), AuditLog.changed_by == MARKER, AuditLog.operation == "UPDATE")
        .order_by(AuditLog.field_name)
    )
    return [tuple(row) for row in rows]


def _home(org: Organization, user: User, classification: PropertyClassification) -> Property:
    rental_type = PropertyType.SHORT_TERM if classification is PropertyClassification.INVESTMENT else None
    return Property(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=f"{classification.value} house",
        classification=classification, type=rental_type,
    )


def test_the_migration_continues_the_revision_chain() -> None:
    module = load_migration()
    assert (module.down_revision, module.revision) == ("splitconsist261201", "taxfollowcat261201")


class TestWhatIsRepaired:
    @pytest.mark.asyncio
    async def test_a_row_a_person_refiled_gets_both_fields_and_its_return_is_flagged(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, filed_by_person_at=at(10))
        draft = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
        filed = TaxReturn(organization_id=test_org.id, tax_year=2025, status="filed", needs_recompute=False)
        db.add_all([txn, draft, filed, refiled(txn, changed_by=test_user.id)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)
        assert await _needs_recompute(db, draft) is True
        assert await _needs_recompute(db, filed) is False

    @pytest.mark.asyncio
    async def test_a_document_row_a_payee_rule_refiled_is_repaired(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, extraction_id=uuid.uuid4())
        db.add_all([txn, refiled(txn, old_category="other_expense")])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)

    @pytest.mark.asyncio
    async def test_a_row_moved_out_of_personal_is_repaired(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([txn, audit(txn, "transaction_scope", "personal", "rental", at(10), test_user.id)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)

    @pytest.mark.asyncio
    async def test_a_bank_row_moved_to_transfer_and_back_is_repaired(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        # The transfer turned tax_relevant off in the same edit; moving back never turned it on.
        txn = stale_row(test_org.id, test_user.id, tax_relevant=False)
        db.add_all([
            txn,
            audit(txn, "transaction_type", "expense", "transfer", at(5), test_user.id),
            audit(txn, "category", "cleaning_expense", "transfer", at(5), test_user.id),
            audit(txn, "tax_relevant", "True", "False", at(5), test_user.id),
            audit(txn, "transaction_type", "transfer", "expense", at(20), test_user.id),
            audit(txn, "category", "transfer", "cleaning_expense", at(20), test_user.id),
        ])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)

    @pytest.mark.asyncio
    async def test_a_tax_relevant_a_person_turned_off_before_a_later_refile_is_repaired(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([
            txn,
            audit(txn, "tax_relevant", "True", "False", at(5), test_user.id),
            refiled(txn, at(10), test_user.id, old_category="other_expense"),
        ])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)

    @pytest.mark.asyncio
    @pytest.mark.parametrize("scope_or_type", ["transaction_scope", "transaction_type"])
    async def test_a_false_written_by_a_move_to_personal_or_transfer_is_not_a_persons(
        self, db: AsyncSession, test_user: User, test_org: Organization, scope_or_type: str,
    ) -> None:
        # Written a second apart in one flush, after the latest refile on record.
        moved_to = "personal" if scope_or_type == "transaction_scope" else "transfer"
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([
            txn,
            refiled(txn, at(5), test_user.id),
            audit(txn, scope_or_type, "rental", moved_to, at(10), test_user.id),
            audit(txn, "tax_relevant", "True", "False", at(10 + 1 / 60), test_user.id),
        ])
        await db.commit()

        await run_repair(db)

        assert (await _fields(db, txn))[0] is True

    @pytest.mark.asyncio
    async def test_a_missing_line_is_filled_when_tax_relevant_is_already_on(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, tax_relevant=True)
        db.add_all([txn, refiled(txn)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)

    @pytest.mark.asyncio
    async def test_a_business_row_gets_tax_relevant_but_no_schedule_e_line(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, transaction_scope="business")
        db.add_all([txn, refiled(txn)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, None)

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "classification,category,expected",
        [
            (PropertyClassification.PRIMARY_RESIDENCE, "maintenance", False),
            (PropertyClassification.SECOND_HOME, "utilities", False),
            (PropertyClassification.PRIMARY_RESIDENCE, "mortgage_interest", True),
            (PropertyClassification.SECOND_HOME, "taxes", True),
            (PropertyClassification.INVESTMENT, "maintenance", True),
        ],
    )
    async def test_on_a_home_only_mortgage_interest_and_taxes_become_tax_relevant(
        self, db: AsyncSession, test_user: User, test_org: Organization,
        classification: PropertyClassification, category: str, expected: bool,
    ) -> None:
        house = _home(test_org, test_user, classification)
        txn = stale_row(test_org.id, test_user.id, property_id=house.id, category=category, tags=[category])
        db.add_all([house, txn, refiled(txn)])
        await db.commit()

        await run_repair(db)

        assert (await _fields(db, txn))[0] is expected

    @pytest.mark.asyncio
    async def test_a_business_row_on_a_home_becomes_tax_relevant(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        # A home office's utilities count on Schedule C; the home rule is for rental rows.
        house = _home(test_org, test_user, PropertyClassification.PRIMARY_RESIDENCE)
        txn = stale_row(
            test_org.id, test_user.id, property_id=house.id, transaction_scope="business",
            category="utilities", tags=["utilities"],
        )
        db.add_all([house, txn, refiled(txn)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, None)


class TestWhatIsLeftAlone:
    @pytest.mark.asyncio
    async def test_a_document_row_a_person_filed_only_under_a_property_keeps_its_reading(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        # The reading said not tax-relevant; the person only chose the property.
        txn = stale_row(
            test_org.id, test_user.id, extraction_id=uuid.uuid4(), filed_by_person_at=at(10),
            schedule_e_line=LINE_7,
        )
        db.add_all([txn, audit(txn, "property_id", None, str(uuid.uuid4()), at(10), test_user.id)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (False, LINE_7)
        assert await _repair_trail(db, txn) == []

    @pytest.mark.asyncio
    async def test_a_hand_entered_row_whose_category_never_changed_is_left_alone(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        # filed_by_person_at was backfilled to created_at for every hand-entered row.
        txn = stale_row(test_org.id, test_user.id, is_manual=True, filed_by_person_at=datetime(2026, 6, 15, tzinfo=timezone.utc))
        db.add(txn)
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (False, None)

    @pytest.mark.asyncio
    async def test_a_bank_row_with_no_category_change_on_record_is_left_alone(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([txn, audit(txn, "description", "ACME", "Acme Cleaners", at(10), test_user.id)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (False, None)

    @pytest.mark.asyncio
    @pytest.mark.parametrize("person", [True, False], ids=["person", "worker-acting-for-them"])
    async def test_tax_relevant_turned_off_after_the_last_refile_stands_but_the_line_is_filled(
        self, db: AsyncSession, test_user: User, test_org: Organization, person: bool,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([
            txn,
            refiled(txn, at(5), test_user.id),
            audit(txn, "tax_relevant", "True", "False", at(10), test_user.id if person else None),
        ])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (False, LINE_7)

    @pytest.mark.asyncio
    async def test_a_false_in_the_same_edit_as_the_refile_stands_whichever_was_stamped_first(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        # One edit set the category and turned tax_relevant off; the off was stamped a second earlier.
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([
            txn,
            audit(txn, "tax_relevant", "True", "False", at(10), test_user.id),
            refiled(txn, at(10 + 1 / 60), test_user.id),
        ])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (False, LINE_7)

    @pytest.mark.asyncio
    async def test_a_false_long_after_a_move_to_transfer_is_a_persons(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id)
        db.add_all([
            txn,
            refiled(txn, at(5), test_user.id),
            audit(txn, "transaction_type", "expense", "transfer", at(10), test_user.id),
            audit(txn, "tax_relevant", "True", "False", at(10.5), test_user.id),
        ])
        await db.commit()

        await run_repair(db)

        assert (await _fields(db, txn))[0] is False

    @pytest.mark.asyncio
    async def test_a_line_that_is_set_is_kept_even_when_it_is_not_the_categorys(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, schedule_e_line="line_19_other")
        db.add_all([txn, refiled(txn)])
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
            {"deleted_at": datetime(2026, 7, 1, tzinfo=timezone.utc), "status": "duplicate"},
        ],
        ids=["personal", "transfer", "uncategorized", "principal", "deposit", "deleted"],
    )
    async def test_rows_that_never_reach_a_tax_form_are_left_alone(
        self, db: AsyncSession, test_user: User, test_org: Organization, fields: dict[str, object],
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, **fields)
        db.add_all([txn, refiled(txn, old_category="other_expense")])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (False, None)


class TestTheRecord:
    @pytest.mark.asyncio
    async def test_every_repaired_value_is_in_the_audit_log(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        both = stale_row(test_org.id, test_user.id)
        line_only = stale_row(test_org.id, test_user.id, tax_relevant=True)
        db.add_all([both, line_only, refiled(both), refiled(line_only)])
        await db.commit()

        await run_repair(db)

        assert await _repair_trail(db, both) == [
            ("schedule_e_line", None, LINE_7),
            ("tax_relevant", "False", "True"),
        ]
        assert await _repair_trail(db, line_only) == [("schedule_e_line", None, LINE_7)]

    @pytest.mark.asyncio
    async def test_a_second_run_changes_nothing_and_the_downgrade_does_nothing(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id)
        draft = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
        db.add_all([txn, draft, refiled(txn)])
        await db.commit()
        await run_repair(db)
        assert await _needs_recompute(db, draft) is True
        draft.needs_recompute = False
        await db.commit()

        await run_repair(db)
        await run_repair(db, "downgrade")

        assert await _fields(db, txn) == (True, LINE_7)
        assert await _needs_recompute(db, draft) is False
        assert len(await _repair_trail(db, txn)) == 2


class TestWhichReturnsAreFlagged:
    @pytest.mark.asyncio
    async def test_only_workspaces_where_an_approved_row_became_tax_relevant(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        counted_org, line_only_org, pending_org = test_org.id, uuid.uuid4(), uuid.uuid4()
        db.add_all([
            Organization(id=line_only_org, name="Line only", created_by=test_user.id),
            Organization(id=pending_org, name="Pending only", created_by=test_user.id),
        ])
        await db.flush()
        counted = stale_row(counted_org, test_user.id)
        # Its line is filled, but a person keeps it off the forms, so no total moves.
        line_only = stale_row(line_only_org, test_user.id)
        pending = stale_row(pending_org, test_user.id, status="pending")
        returns = {
            org_id: TaxReturn(organization_id=org_id, tax_year=2026, needs_recompute=False)
            for org_id in (counted_org, line_only_org, pending_org)
        }
        db.add_all([
            counted, line_only, pending, *returns.values(),
            refiled(counted), refiled(pending), refiled(line_only, at(5)),
            audit(line_only, "tax_relevant", "True", "False", at(10), test_user.id),
        ])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, line_only) == (False, LINE_7)
        assert await _fields(db, pending) == (True, LINE_7)
        assert {org_id: await _needs_recompute(db, r) for org_id, r in returns.items()} == {
            counted_org: True, line_only_org: False, pending_org: False,
        }

    @pytest.mark.asyncio
    async def test_a_line_filled_on_a_tax_relevant_row_flags_only_its_years_return(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = stale_row(test_org.id, test_user.id, tax_relevant=True)
        this_year = TaxReturn(organization_id=test_org.id, tax_year=2026, needs_recompute=False)
        last_year = TaxReturn(organization_id=test_org.id, tax_year=2025, needs_recompute=False)
        db.add_all([txn, this_year, last_year, refiled(txn)])
        await db.commit()

        await run_repair(db)

        assert await _fields(db, txn) == (True, LINE_7)
        assert (await _needs_recompute(db, this_year), await _needs_recompute(db, last_year)) == (True, False)

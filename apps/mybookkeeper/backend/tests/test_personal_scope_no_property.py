"""Personal spending is never filed under a property.

A personal row is not rental finance, so it never carries a property or a
property split. Pinned here:

* re-scoping a row to personal clears the property and split it had, like its
  tax fields;
* a property someone names for a personal row is refused (422), on create,
  edit and bank CSV import, rather than silently dropped;
* a personal row can't be split, and a payee rule filing a row as personal
  clears its property and split;
* "keep this one" on a personal duplicate leaves it personal;
* the database refuses a personal row with a property.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from httpx import AsyncClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.core.permissions import current_org_member, require_write_access
from app.core.property_split_constants import SPLIT_NOT_FOR_PERSONAL
from app.core.transaction_scope_messages import PERSONAL_HAS_NO_PROPERTY
from app.main import app
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.classification import classification_rule_repo
from app.schemas.classification.rule_filing import RuleFiling
from app.services.classification import rule_actions
from app.services.transactions import import_service
from app.services.transactions.personal_property_error import PersonalPropertyError
from app.services.transactions.property_split_service import apply_split
from app.services.transactions.scope_rules import scope_overrides
from tests import test_property_split_api as split_api
from tests import test_transaction_routes as routes
from tests.test_transaction_routes import _seed_transaction

client = routes.client
org = routes.org
owner = routes.owner
_patch_service_session = routes._patch_service_session
_patch_split_session = split_api._patch_split_session
houses = split_api.houses

_CSV = b"Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\nDEBIT,06/15/2025,H-E-B,-82.40,DEBIT_CARD,1000.00,\n"


def test_a_personal_row_has_its_property_forced_off() -> None:
    assert scope_overrides(transaction_scope="personal", spending_category_id=None)["property_id"] is None


class TestReScoping:
    @pytest.mark.asyncio
    async def test_rescoping_to_personal_clears_the_property(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(
            db, org, owner, property_id=houses[0].id, tax_relevant=True,
            schedule_e_line="line_7_cleaning_maintenance",
        )

        resp = await client.patch(f"/transactions/{txn.id}", json={"transaction_scope": "personal"})

        assert resp.status_code == 200
        body = resp.json()
        assert (body["transaction_scope"], body["property_id"]) == ("personal", None)
        assert (body["tax_relevant"], body["schedule_e_line"]) == (False, None)

    @pytest.mark.asyncio
    async def test_rescoping_a_split_row_to_personal_clears_the_split(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(db, org, owner, amount=Decimal("90.00"))
        await client.put(
            f"/transactions/{txn.id}/property-splits", json={"even_across": [str(h.id) for h in houses]},
        )

        resp = await client.patch(f"/transactions/{txn.id}", json={"transaction_scope": "personal"})

        assert resp.status_code == 200
        assert (resp.json()["property_id"], resp.json()["property_splits"]) == (None, [])
        assert await split_api._share_rows(db, txn.id) == 0

    @pytest.mark.asyncio
    async def test_personal_with_an_explicit_null_property_is_fine(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(db, org, owner, property_id=houses[0].id)

        resp = await client.patch(
            f"/transactions/{txn.id}", json={"transaction_scope": "personal", "property_id": None},
        )

        assert resp.status_code == 200
        assert resp.json()["property_id"] is None

    @pytest.mark.asyncio
    async def test_rescoping_to_rental_with_a_property_files_it_there(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(db, org, owner, transaction_scope="personal")

        resp = await client.patch(
            f"/transactions/{txn.id}",
            json={"transaction_scope": "rental", "property_id": str(houses[1].id)},
        )

        assert resp.status_code == 200
        assert (resp.json()["transaction_scope"], resp.json()["property_id"]) == ("rental", str(houses[1].id))


class TestNamingAPropertyForAPersonalRow:
    @pytest.mark.asyncio
    async def test_picking_a_property_on_a_personal_row_is_refused(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(db, org, owner, transaction_scope="personal", vendor="H-E-B")

        resp = await client.patch(
            f"/transactions/{txn.id}", json={"property_id": str(houses[0].id), "vendor": "HEB"},
        )

        assert resp.status_code == 422
        assert resp.json()["detail"] == PERSONAL_HAS_NO_PROPERTY
        await db.refresh(txn)
        assert (txn.property_id, txn.vendor, txn.transaction_scope) == (None, "H-E-B", "personal")

    @pytest.mark.asyncio
    async def test_rescoping_to_personal_and_picking_a_property_is_refused(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(db, org, owner)

        resp = await client.patch(
            f"/transactions/{txn.id}",
            json={"transaction_scope": "personal", "property_id": str(houses[0].id)},
        )

        assert resp.status_code == 422
        assert resp.json()["detail"] == PERSONAL_HAS_NO_PROPERTY
        await db.refresh(txn)
        assert (txn.transaction_scope, txn.property_id) == ("rental", None)

    @pytest.mark.asyncio
    async def test_creating_a_personal_row_with_a_property_is_refused(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        resp = await client.post("/transactions", json={
            "transaction_date": "2025-06-15", "vendor": "H-E-B", "amount": "82.40",
            "transaction_type": "expense", "category": "other_expense",
            "transaction_scope": "personal", "property_id": str(houses[0].id),
        })

        assert resp.status_code == 422
        assert resp.json()["detail"] == PERSONAL_HAS_NO_PROPERTY
        listed = await client.get("/transactions")
        assert listed.json() == []

    @pytest.mark.asyncio
    async def test_creating_a_personal_row_without_a_property_works(
        self, client: AsyncClient, db: AsyncSession, org, owner,
    ) -> None:
        resp = await client.post("/transactions", json={
            "transaction_date": "2025-06-15", "vendor": "H-E-B", "amount": "82.40",
            "transaction_type": "expense", "category": "other_expense",
            "transaction_scope": "personal", "tax_relevant": True,
        })

        assert resp.status_code == 201
        assert (resp.json()["transaction_scope"], resp.json()["property_id"]) == ("personal", None)
        assert resp.json()["tax_relevant"] is False

    @pytest.mark.asyncio
    async def test_a_personal_bank_csv_import_with_a_property_is_refused(self) -> None:
        ctx = RequestContext(organization_id=uuid.uuid4(), user_id=uuid.uuid4(), org_role="owner")

        with pytest.raises(PersonalPropertyError, match=PERSONAL_HAS_NO_PROPERTY):
            await import_service.import_bank_csv_file(
                ctx, _CSV, "chase.csv", uuid.uuid4(), transaction_scope="personal",
            )

    def test_the_import_route_answers_422(self) -> None:
        ctx = RequestContext(organization_id=uuid.uuid4(), user_id=uuid.uuid4(), org_role=OrgRole.OWNER)
        app.dependency_overrides[current_org_member] = lambda: ctx
        app.dependency_overrides[require_write_access] = lambda: ctx
        try:
            with patch(
                "app.api.imports.import_service.import_bank_csv_file",
                new_callable=AsyncMock, side_effect=PersonalPropertyError(PERSONAL_HAS_NO_PROPERTY),
            ):
                response = TestClient(app).post(
                    f"/imports/bank-csv?property_id={uuid.uuid4()}&transaction_scope=personal",
                    files={"file": ("chase.csv", _CSV, "text/csv")},
                )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 422
        assert response.json()["detail"] == PERSONAL_HAS_NO_PROPERTY


class TestSplits:
    @pytest.mark.asyncio
    async def test_a_personal_row_cant_be_split(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        txn = await _seed_transaction(db, org, owner, transaction_scope="personal", amount=Decimal("90.00"))

        resp = await client.put(
            f"/transactions/{txn.id}/property-splits", json={"even_across": [str(h.id) for h in houses]},
        )

        assert resp.status_code == 422
        assert resp.json()["detail"] == SPLIT_NOT_FOR_PERSONAL
        assert await split_api._share_rows(db, txn.id) == 0


class TestPayeeRuleFilingAsPersonal:
    @pytest.mark.asyncio
    async def test_clears_the_property_and_split(self, db: AsyncSession, org, owner, houses) -> None:
        rule = await classification_rule_repo.upsert_rule(
            db, organization_id=org.id, match_type="vendor", pattern="H-E-B", category="other_expense",
            created_by=owner.id, source="manual", property_id=None,
            filing=RuleFiling(transaction_scope="personal", split_property_ids=[]),
        )
        on_one = await _seed_transaction(db, org, owner, vendor="H-E-B", property_id=houses[0].id)
        split = await _seed_transaction(db, org, owner, vendor="H-E-B", amount=Decimal("90.00"))
        await apply_split(db, split, [(h.id, Decimal("30.00")) for h in houses])

        for txn in (on_one, split):
            classifications = await rule_actions.landing_classifications(db, rule, [txn])
            assert await rule_actions.file_by_rule(db, txn, rule, classifications) is True
        await db.flush()

        for txn in (on_one, split):
            assert (txn.transaction_scope, txn.property_id, txn.property_splits) == ("personal", None, [])
        assert await split_api._share_rows(db, split.id) == 0


class TestKeepingAPersonalDuplicate:
    @pytest.mark.asyncio
    async def test_the_kept_row_stays_personal_and_off_the_tax_return(
        self, client: AsyncClient, db: AsyncSession, org, owner, houses,
    ) -> None:
        keep = await _seed_transaction(db, org, owner, transaction_scope="personal", status="approved")
        removed = await _seed_transaction(
            db, org, owner, property_id=houses[0].id, tax_relevant=True,
            schedule_e_line="line_7_cleaning_maintenance", status="approved",
        )

        resp = await client.post(
            "/transactions/duplicates/keep", json={"keep_id": str(keep.id), "delete_ids": [str(removed.id)]},
        )

        assert resp.status_code == 200
        await db.refresh(keep)
        assert (keep.transaction_scope, keep.property_id, keep.tax_relevant) == ("personal", None, False)


@pytest_asyncio.fixture()
async def a_house(db: AsyncSession, org: Organization, owner: User) -> Property:
    house = Property(id=uuid.uuid4(), organization_id=org.id, user_id=owner.id, name="6732 Peerless")
    db.add(house)
    await db.commit()
    return house


class TestDatabaseConstraint:
    @pytest.mark.asyncio
    async def test_a_personal_row_with_a_property_is_refused(
        self, db: AsyncSession, org, owner, a_house,
    ) -> None:
        db.add(Transaction(
            organization_id=org.id, user_id=owner.id, property_id=a_house.id, transaction_scope="personal",
            transaction_date=_dt.date(2025, 6, 15), tax_year=2025, amount=Decimal("82.40"),
            transaction_type="expense", category="other_expense", status="approved", tax_relevant=False,
        ))
        with pytest.raises(IntegrityError, match="chk_txn_personal_no_property"):
            await db.commit()
        await db.rollback()

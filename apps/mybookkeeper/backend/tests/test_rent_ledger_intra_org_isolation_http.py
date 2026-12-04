"""HTTP-level isolation for the rent ledger between two members of ONE org.

Applicants are scoped per user inside an organization, so a rent schedule or
charge is reachable only through a tenant the caller owns. Member A owns a
tenant with a schedule and a charge; member B (an admin of the same org, so
write access is not what stops them) must get the app's not-found answer on
every read and write of those rows, while A keeps full access.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from decimal import Decimal
from typing import NamedTuple
from unittest.mock import patch

import pytest
import pytest_asyncio
from app.core.auth import current_active_user
from app.core.context import RequestContext
from app.core.permissions import current_org_member
from app.main import app
from app.models.applicants.applicant import Applicant
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.rent.rent_charge import RentCharge
from app.models.rent.rent_kept_overpayment import RentKeptOverpayment
from app.models.rent.rent_schedule import RentSchedule
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import organization_repo
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from tests.utc_today import utc_today

_SESSION_PATCH_TARGETS = (
    "app.services.rent.rent_ledger_service.unit_of_work",
    "app.services.rent.rent_schedule_service.unit_of_work",
    "app.services.rent.rent_overpayment_service.unit_of_work",
)


class SharedOrg(NamedTuple):
    org: Organization
    member_a: User
    member_b: User


class TenantRows(NamedTuple):
    applicant_id: uuid.UUID
    schedule_id: uuid.UUID
    charge_id: uuid.UUID
    payment_id: uuid.UUID


def _user(label: str) -> User:
    return User(
        id=uuid.uuid4(),
        email=f"{label}-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password="fakehash",
        is_active=True,
        is_superuser=False,
        is_verified=True,
    )


@pytest.fixture(autouse=True)
def _share_test_session(db: AsyncSession):
    @asynccontextmanager
    async def _fake_session():
        yield db

    patches = [patch(target, _fake_session) for target in _SESSION_PATCH_TARGETS]
    for p in patches:
        p.start()
    yield
    for p in patches:
        p.stop()


@pytest_asyncio.fixture()
async def shared_org(db: AsyncSession) -> SharedOrg:
    member_a, member_b = _user("a"), _user("b")
    db.add_all([member_a, member_b])
    await db.commit()
    org = await organization_repo.create(db, "Shared Org", member_a.id)
    db.add(OrganizationMember(organization_id=org.id, user_id=member_b.id, org_role="admin"))
    await db.commit()
    await db.refresh(org)
    return SharedOrg(org, member_a, member_b)


@pytest_asyncio.fixture()
async def a_rows(db: AsyncSession, shared_org: SharedOrg) -> TenantRows:
    org_id, user_id = shared_org.org.id, shared_org.member_a.id
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id, stage="lease_signed",
    )
    db.add(applicant)
    await db.flush()
    schedule = RentSchedule(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        applicant_id=applicant.id, amount=Decimal("1000.00"),
        cadence="monthly", start_date=_dt.date(2026, 1, 1),
    )
    charge = RentCharge(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        applicant_id=applicant.id, charge_type="other",
        period_start=_dt.date(2026, 2, 1), period_end=_dt.date(2026, 2, 1),
        due_date=_dt.date(2026, 2, 1), amount=Decimal("50.00"),
    )
    payment = Transaction(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        applicant_id=applicant.id, transaction_date=_dt.date(2026, 2, 1),
        tax_year=2026, amount=Decimal("80.00"), transaction_type="income",
        category="rental_revenue", status="approved",
    )
    db.add_all([schedule, charge, payment])
    await db.commit()
    return TenantRows(applicant.id, schedule.id, charge.id, payment.id)


@pytest_asyncio.fixture()
async def client_as(
    shared_org: SharedOrg,
) -> AsyncIterator[Callable[[User, str], AsyncClient]]:
    """Return a factory that points the app's auth context at one member."""
    client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")

    def _as(user: User, role: str) -> AsyncClient:
        async def _ctx() -> RequestContext:
            return RequestContext(
                organization_id=shared_org.org.id, user_id=user.id, org_role=role,
            )

        app.dependency_overrides[current_active_user] = lambda: None
        app.dependency_overrides[current_org_member] = _ctx
        return client

    async with client:
        yield _as
    app.dependency_overrides.clear()


async def _reload_schedule(db: AsyncSession, schedule_id: uuid.UUID) -> RentSchedule:
    schedule = await db.get(RentSchedule, schedule_id)
    await db.refresh(schedule)
    return schedule


async def _reload_charge(db: AsyncSession, charge_id: uuid.UUID) -> RentCharge:
    charge = await db.get(RentCharge, charge_id)
    await db.refresh(charge)
    return charge


async def _spilling_payment(db: AsyncSession, payment_id: uuid.UUID) -> None:
    """Make A's Feb 1 payment pay January, February's rent and fee, and $80 of
    March ahead of time."""
    payment = await db.get(Transaction, payment_id)
    payment.amount = Decimal("2130.00")
    await db.commit()


def _keep_body(kept_amount: str = "80.00") -> dict[str, str]:
    return {"as_of": utc_today().isoformat(), "kept_amount": kept_amount}


async def _kept_payment_ids(db: AsyncSession) -> set[uuid.UUID]:
    return set((await db.execute(select(RentKeptOverpayment.transaction_id))).scalars().all())


class TestOtherMemberCannotTouchRentRows:
    @pytest.mark.asyncio
    async def test_cannot_read_ledger(
        self, client_as, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_b, "admin").get(
            f"/rent-ledger/tenants/{a_rows.applicant_id}",
            params={"as_of": utc_today().isoformat()},
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_cannot_update_schedule(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_b, "admin").patch(
            f"/rent-ledger/schedules/{a_rows.schedule_id}",
            json={"notes": "hijacked", "today": utc_today().isoformat()},
        )
        assert resp.status_code == 404
        assert (await _reload_schedule(db, a_rows.schedule_id)).notes != "hijacked"

    @pytest.mark.asyncio
    async def test_cannot_delete_schedule(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_b, "admin").delete(
            f"/rent-ledger/schedules/{a_rows.schedule_id}",
        )
        assert resp.status_code == 404
        assert (await _reload_schedule(db, a_rows.schedule_id)).deleted_at is None

    @pytest.mark.asyncio
    async def test_cannot_waive_charge(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_b, "admin").post(
            f"/rent-ledger/charges/{a_rows.charge_id}/waive", json={"reason": "not yours"},
        )
        assert resp.status_code == 404
        assert (await _reload_charge(db, a_rows.charge_id)).waived_at is None

    @pytest.mark.asyncio
    async def test_cannot_unwaive_charge(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        waived = await client_as(shared_org.member_a, "owner").post(
            f"/rent-ledger/charges/{a_rows.charge_id}/waive", json={"reason": "comped"},
        )
        assert waived.status_code == 204

        resp = await client_as(shared_org.member_b, "admin").delete(
            f"/rent-ledger/charges/{a_rows.charge_id}/waive",
        )
        assert resp.status_code == 404
        charge = await _reload_charge(db, a_rows.charge_id)
        assert charge.waived_at is not None
        assert charge.waived_reason == "comped"

    @pytest.mark.asyncio
    async def test_cannot_delete_charge(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_b, "admin").delete(
            f"/rent-ledger/charges/{a_rows.charge_id}",
        )
        assert resp.status_code == 404
        assert (await _reload_charge(db, a_rows.charge_id)).deleted_at is None

    @pytest.mark.asyncio
    async def test_cannot_keep_or_release_an_overpayment(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        await _spilling_payment(db, a_rows.payment_id)
        url = f"/rent-ledger/payments/{a_rows.payment_id}/keep-overpayment"
        resp = await client_as(shared_org.member_b, "admin").post(url, json=_keep_body())
        assert resp.status_code == 404
        assert await _kept_payment_ids(db) == set()

        kept = await client_as(shared_org.member_a, "owner").post(url, json=_keep_body())
        assert kept.status_code == 204
        resp = await client_as(shared_org.member_b, "admin").delete(url)
        assert resp.status_code == 404
        assert await _kept_payment_ids(db) == {a_rows.payment_id}


class TestOwningMemberKeepsAccess:
    @pytest.mark.asyncio
    async def test_can_read_ledger(
        self, client_as, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_a, "owner").get(
            f"/rent-ledger/tenants/{a_rows.applicant_id}",
            params={"as_of": utc_today().isoformat()},
        )
        assert resp.status_code == 200
        assert str(a_rows.charge_id) in {c["id"] for c in resp.json()["charges"]}

    @pytest.mark.asyncio
    async def test_can_update_schedule(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_a, "owner").patch(
            f"/rent-ledger/schedules/{a_rows.schedule_id}",
            json={"notes": "mine", "today": utc_today().isoformat()},
        )
        assert resp.status_code == 200
        assert (await _reload_schedule(db, a_rows.schedule_id)).notes == "mine"

    @pytest.mark.asyncio
    async def test_can_delete_schedule(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_a, "owner").delete(
            f"/rent-ledger/schedules/{a_rows.schedule_id}",
        )
        assert resp.status_code == 204
        assert (await _reload_schedule(db, a_rows.schedule_id)).deleted_at is not None

    @pytest.mark.asyncio
    async def test_can_waive_and_unwaive_charge(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        client = client_as(shared_org.member_a, "owner")
        waived = await client.post(
            f"/rent-ledger/charges/{a_rows.charge_id}/waive", json={"reason": "comped"},
        )
        assert waived.status_code == 204
        assert (await _reload_charge(db, a_rows.charge_id)).waived_at is not None

        restored = await client.delete(f"/rent-ledger/charges/{a_rows.charge_id}/waive")
        assert restored.status_code == 204
        assert (await _reload_charge(db, a_rows.charge_id)).waived_at is None

    @pytest.mark.asyncio
    async def test_can_delete_charge(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_a, "owner").delete(
            f"/rent-ledger/charges/{a_rows.charge_id}",
        )
        assert resp.status_code == 204
        assert (await _reload_charge(db, a_rows.charge_id)).deleted_at is not None

    @pytest.mark.asyncio
    async def test_can_keep_and_release_an_overpayment(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        await _spilling_payment(db, a_rows.payment_id)
        client = client_as(shared_org.member_a, "owner")
        url = f"/rent-ledger/payments/{a_rows.payment_id}/keep-overpayment"
        ledger_url = f"/rent-ledger/tenants/{a_rows.applicant_id}"
        as_of = {"as_of": utc_today().isoformat()}

        [offered] = (await client.get(ledger_url, params=as_of)).json()["payments"]
        assert offered["keepable_overpayment"] == "80.00"
        kept = await client.post(url, json=_keep_body(offered["keepable_overpayment"]))
        assert kept.status_code == 204
        assert await _kept_payment_ids(db) == {a_rows.payment_id}
        [payment] = (await client.get(ledger_url, params=as_of)).json()["payments"]
        assert payment["keeps_overpayment"] is True
        assert payment["overpaid"] == "80.00"
        assert payment["keep_choice_outdated"] is False

        released = await client.delete(url)
        assert released.status_code == 204
        assert await _kept_payment_ids(db) == set()

    @pytest.mark.asyncio
    async def test_a_viewer_cannot_keep_an_overpayment(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        resp = await client_as(shared_org.member_a, "viewer").post(
            f"/rent-ledger/payments/{a_rows.payment_id}/keep-overpayment",
            json=_keep_body(),
        )
        assert resp.status_code == 403
        assert await _kept_payment_ids(db) == set()

    @pytest.mark.asyncio
    async def test_keeping_an_amount_not_on_offer_is_a_conflict(
        self, client_as, db: AsyncSession, shared_org: SharedOrg, a_rows: TenantRows,
    ) -> None:
        client = client_as(shared_org.member_a, "owner")
        url = f"/rent-ledger/payments/{a_rows.payment_id}/keep-overpayment"

        # The $80 payment fits inside January's rent: nothing to keep.
        nothing = await client.post(url, json=_keep_body())
        assert nothing.status_code == 409
        assert nothing.json()["detail"] == "This payment has no extra to keep."

        await _spilling_payment(db, a_rows.payment_id)
        stale = await client.post(url, json=_keep_body("75.00"))
        assert stale.status_code == 409
        assert stale.json()["detail"] == (
            "This payment's extra has changed. Refresh and try again."
        )
        assert await _kept_payment_ids(db) == set()

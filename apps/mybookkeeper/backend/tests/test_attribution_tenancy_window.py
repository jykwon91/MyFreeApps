"""Auto-attribution picks tenants by the payment's date, not by today.

A bank sync pulls years of history and a final payment can arrive after
move-out, so "was a tenant on the transaction date" decides who may receive a
payment. A lease's end alone never disqualifies, but past the grace period a tenant the host
never ended is only proposed for review; the host ending the tenancy disqualifies after the
grace period; a deposit may precede the lease start.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tenancy_window_constants import POST_END_GRACE_DAYS, PRE_START_GRACE_DAYS
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.transactions.rent_attribution_review_queue import (
    RentAttributionReviewQueue,
)
from app.models.transactions.transaction import Transaction
from app.repositories.applicants import applicant_repo
from app.repositories.transactions import payer_alias_repo
from app.services.plaid import plaid_rent_attribution
from app.services.transactions import attribution_helpers
from app.services.transactions.attribution_helpers import get_tenant_roster
from app.services.transactions.attribution_service import maybe_attribute_payment

RECEIPT = "app.services.transactions.attribution_service.receipt_service.create_pending_receipt_in_session"
D = _dt.date
NAME = "Maria Garcia"


def _ended(day: _dt.date) -> _dt.datetime:
    return _dt.datetime(day.year, day.month, day.day, 12, tzinfo=_dt.timezone.utc)


async def _tenant(
    db: AsyncSession, org: uuid.UUID, user: uuid.UUID, name: str = NAME, *,
    lease: tuple[_dt.date, _dt.date | None] | None = None, ended_on: _dt.date | None = None,
) -> Applicant:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed",
        legal_name=name, tenant_ended_at=_ended(ended_on) if ended_on else None,
    )
    db.add(applicant)
    await db.flush()
    if lease is not None:
        db.add(SignedLease(
            user_id=user, organization_id=org, applicant_id=applicant.id,
            kind="imported", status="active", starts_on=lease[0], ends_on=lease[1],
        ))
        await db.flush()
    return applicant


async def _txn(
    db: AsyncSession, org: uuid.UUID, user: uuid.UUID, on: _dt.date, payer: str = NAME,
) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org, user_id=user, transaction_date=on,
        tax_year=on.year, amount="1600.00", transaction_type="income",
        category="uncategorized", status="approved", is_manual=False, payer_name=payer,
    )
    db.add(txn)
    await db.flush()
    return txn


async def _review_rows(db: AsyncSession, txn: Transaction) -> list[RentAttributionReviewQueue]:
    result = await db.execute(
        select(RentAttributionReviewQueue).where(RentAttributionReviewQueue.transaction_id == txn.id)
    )
    return list(result.scalars().all())


async def _attribute(
    db: AsyncSession, org: uuid.UUID, user: uuid.UUID, on: _dt.date, payer: str = NAME,
) -> Transaction:
    txn = await _txn(db, org, user, on, payer)
    with patch(RECEIPT, new_callable=AsyncMock):
        await maybe_attribute_payment(
            db, txn=txn, payer_name=payer, organization_id=org, user_id=user,
            payer_confirmed_by_bank=True,
        )
    return txn


Ids = tuple[uuid.UUID, uuid.UUID]


@pytest.fixture
def ids() -> Ids:
    return uuid.uuid4(), uuid.uuid4()


LEASE = (D(2026, 1, 1), D(2026, 6, 30))


@pytest.mark.asyncio
async def test_last_day_of_lease_rent_ingested_later_attributes(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE)
    txn = await _attribute(db, org, user, LEASE[1])
    assert txn.applicant_id == tenant.id


@pytest.mark.asyncio
async def test_payment_shortly_after_lease_end_is_a_holdover_not_a_move_out(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE)
    assert (await _attribute(db, org, user, D(2026, 7, 5))).applicant_id == tenant.id
    assert (await _attribute(db, org, user, LEASE[1] + _dt.timedelta(days=POST_END_GRACE_DAYS))).applicant_id == tenant.id


@pytest.mark.asyncio
async def test_payment_past_the_grace_of_a_lease_never_ended_is_proposed_not_attributed(db: AsyncSession, ids: Ids):
    """A tenant the host never ended may be a holdover, so the host confirms, but nothing auto-approves."""
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE)
    txn = await _attribute(db, org, user, LEASE[1] + _dt.timedelta(days=POST_END_GRACE_DAYS + 1))
    assert txn.applicant_id is None and txn.attribution_source is None
    rows = await _review_rows(db, txn)
    assert [(r.proposed_applicant_id, r.confidence) for r in rows] == [(tenant.id, "fuzzy")]
    later = await _attribute(db, org, user, D(2027, 3, 1))
    assert later.applicant_id is None
    assert [(r.proposed_applicant_id, r.confidence) for r in await _review_rows(db, later)] == [(tenant.id, "fuzzy")]


@pytest.mark.asyncio
async def test_a_learned_alias_is_proposed_not_auto_attributed_past_the_grace(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, "Riley Example", lease=LEASE)
    await payer_alias_repo.upsert(
        db, user_id=user, organization_id=org, payer_name="Devon Example",
        applicant_id=tenant.id, source="confirm",
    )
    within = await _attribute(db, org, user, D(2026, 7, 5), "Devon Example")
    assert within.applicant_id == tenant.id and within.attribution_source == "auto_alias"
    past = await _attribute(db, org, user, D(2027, 3, 1), "Devon Example")
    assert past.applicant_id is None and past.attribution_source is None
    assert [(r.proposed_applicant_id, r.confidence) for r in await _review_rows(db, past)] == [(tenant.id, "fuzzy")]


@pytest.mark.asyncio
async def test_a_host_ended_tenancy_attributes_inside_its_own_grace_though_past_the_lease_grace(db: AsyncSession, ids: Ids):
    """The lease ended 06-30 (grace to 08-14) but the host ended the tenancy 08-15: its grace runs to 09-29."""
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE, ended_on=D(2026, 8, 15))
    inside = D(2026, 8, 15) + _dt.timedelta(days=POST_END_GRACE_DAYS)
    assert (await _attribute(db, org, user, inside)).applicant_id == tenant.id
    assert (await _attribute(db, org, user, inside + _dt.timedelta(days=1))).applicant_id is None


@pytest.mark.asyncio
async def test_a_month_to_month_tenant_is_never_lapsed(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, lease=(D(2025, 1, 1), None))
    assert (await _attribute(db, org, user, D(2027, 3, 1))).applicant_id == tenant.id


@pytest.mark.asyncio
async def test_a_signed_renewal_keeps_the_tenant_current(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE)
    db.add(SignedLease(
        user_id=user, organization_id=org, applicant_id=tenant.id,
        kind="imported", status="active", starts_on=D(2026, 7, 1), ends_on=D(2027, 6, 30),
    ))
    await db.flush()
    assert (await _attribute(db, org, user, D(2027, 3, 1))).applicant_id == tenant.id


@pytest.mark.asyncio
async def test_payment_long_after_tenancy_ended_is_not_attributed(db: AsyncSession, ids: Ids):
    org, user = ids
    await _tenant(db, org, user, lease=LEASE, ended_on=D(2026, 6, 30))
    txn = await _attribute(db, org, user, D(2026, 12, 1))
    assert txn.applicant_id is None
    rows = await _review_rows(db, txn)
    assert [(r.proposed_applicant_id, r.confidence) for r in rows] == [(None, "unmatched")]


@pytest.mark.asyncio
async def test_payment_during_the_tenancy_still_attributes_after_it_ended(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE, ended_on=D(2026, 6, 30))
    assert (await _attribute(db, org, user, D(2026, 3, 1))).applicant_id == tenant.id


@pytest.mark.asyncio
async def test_post_end_grace_boundary(db: AsyncSession, ids: Ids):
    org, user = ids
    ended = D(2026, 6, 30)
    tenant = await _tenant(db, org, user, lease=LEASE, ended_on=ended)
    last = ended + _dt.timedelta(days=POST_END_GRACE_DAYS)
    assert (await _attribute(db, org, user, last)).applicant_id == tenant.id
    after = await _attribute(db, org, user, last + _dt.timedelta(days=1))
    assert after.applicant_id is None
    assert len(await _review_rows(db, after)) == 1


@pytest.mark.asyncio
async def test_pre_start_grace_boundary_and_deposit(db: AsyncSession, ids: Ids):
    org, user = ids
    tenant = await _tenant(db, org, user, lease=LEASE)
    assert (await _attribute(db, org, user, LEASE[0] - _dt.timedelta(days=10))).applicant_id == tenant.id
    first = LEASE[0] - _dt.timedelta(days=PRE_START_GRACE_DAYS)
    assert (await _attribute(db, org, user, first)).applicant_id == tenant.id
    assert (await _attribute(db, org, user, first - _dt.timedelta(days=1))).applicant_id is None


@pytest.mark.asyncio
async def test_ex_tenants_history_does_not_go_to_a_same_named_active_tenant(db: AsyncSession, ids: Ids):
    org, user = ids
    ex = await _tenant(db, org, user, lease=(D(2025, 1, 1), D(2025, 12, 31)), ended_on=D(2025, 12, 31))
    active = await _tenant(db, org, user, lease=(D(2026, 2, 1), D(2027, 1, 31)))
    assert (await _attribute(db, org, user, D(2025, 6, 15))).applicant_id == ex.id
    assert (await _attribute(db, org, user, D(2026, 3, 1))).applicant_id == active.id


@pytest.mark.asyncio
async def test_overlapping_same_name_windows_stay_ambiguous(db: AsyncSession, ids: Ids):
    org, user = ids
    await _tenant(db, org, user, lease=(D(2025, 1, 1), D(2025, 12, 31)), ended_on=D(2025, 12, 31))
    await _tenant(db, org, user, lease=(D(2026, 2, 1), D(2027, 1, 31)))
    # Inside both windows (ex-tenant's post-end grace, new tenant's pre-start grace).
    assert (await _attribute(db, org, user, D(2026, 2, 1))).applicant_id is None


@pytest.mark.asyncio
async def test_lease_cover_tiebreak_proposes_for_review_never_auto_approves(db: AsyncSession, ids: Ids):
    org, user = ids
    await _tenant(db, org, user, lease=(D(2025, 1, 1), D(2025, 6, 30)))  # holdover, lease long over
    second = await _tenant(db, org, user, lease=(D(2025, 9, 1), D(2026, 8, 31)))
    txn = await _attribute(db, org, user, D(2025, 9, 15))
    assert txn.applicant_id is None
    assert txn.attribution_source is None
    rows = await _review_rows(db, txn)
    assert [(r.proposed_applicant_id, r.confidence) for r in rows] == [(second.id, "fuzzy")]


@pytest.mark.asyncio
async def test_tiebreak_never_switches_to_a_different_person(db: AsyncSession, ids: Ids):
    org, user = ids
    # Two exact "Maria Garcia", neither covering the date; a covering "Mario Garcia".
    await _tenant(db, org, user, "Maria Garcia", lease=(D(2024, 1, 1), D(2024, 12, 31)))
    await _tenant(db, org, user, "Maria Garcia", lease=(D(2024, 2, 1), D(2024, 12, 31)))
    await _tenant(db, org, user, "Mario Garcia", lease=(D(2025, 1, 1), D(2026, 12, 31)))
    txn = await _attribute(db, org, user, D(2025, 9, 15), "Maria Garcia")
    assert txn.applicant_id is None
    rows = await _review_rows(db, txn)
    assert [(r.proposed_applicant_id, r.confidence) for r in rows] == [(None, "unmatched")]


@pytest.mark.asyncio
async def test_fuzzy_tie_is_not_settled_by_a_farther_covering_candidate(db: AsyncSession, ids: Ids):
    org, user = ids
    # "Jon Lee" ties between "John Lee" and "Joan Lee" (distance 1), neither covering;
    # "Jane Lee" (distance 2) covers the date but must not be proposed.
    await _tenant(db, org, user, "John Lee", lease=(D(2024, 1, 1), D(2024, 12, 31)))
    await _tenant(db, org, user, "Joan Lee", lease=(D(2024, 1, 1), D(2024, 12, 31)))
    await _tenant(db, org, user, "Jane Lee", lease=(D(2025, 1, 1), D(2026, 12, 31)))
    txn = await _attribute(db, org, user, D(2025, 9, 15), "Jon Lee")
    rows = await _review_rows(db, txn)
    assert txn.applicant_id is None
    assert [(r.proposed_applicant_id, r.confidence) for r in rows] == [(None, "unmatched")]


@pytest.mark.asyncio
async def test_fuzzy_match_to_an_ended_tenant_only_inside_the_window(db: AsyncSession, ids: Ids):
    org, user = ids
    john = await _tenant(db, org, user, "John Lee", lease=LEASE, ended_on=D(2026, 6, 30))
    inside = await _attribute(db, org, user, D(2026, 5, 1), "Jon Lee")
    assert [(r.proposed_applicant_id, r.confidence) for r in await _review_rows(db, inside)] == [(john.id, "fuzzy")]
    late = await _attribute(db, org, user, D(2026, 12, 1), "Jon Lee")
    assert [(r.proposed_applicant_id, r.confidence) for r in await _review_rows(db, late)] == [(None, "unmatched")]


@pytest.mark.asyncio
async def test_list_tenants_needs_today_unless_it_includes_ended(db: AsyncSession, ids: Ids):
    org, user = ids
    with pytest.raises(ValueError):
        await applicant_repo.list_tenants(db, organization_id=org, user_id=user)
    assert await applicant_repo.list_tenants(db, organization_id=org, user_id=user, include_ended=True) == []


@pytest.mark.asyncio
async def test_alias_set_with_an_ended_sibling_is_not_ambiguous(db: AsyncSession, ids: Ids):
    org, user = ids
    ex = await _tenant(db, org, user, "Parker Example", lease=(D(2025, 1, 1), D(2025, 12, 31)), ended_on=D(2025, 12, 31))
    active = await _tenant(db, org, user, "Riley Example", lease=(D(2026, 6, 1), D(2027, 5, 31)))
    for tenant in (ex, active):
        await payer_alias_repo.upsert(
            db, user_id=user, organization_id=org, payer_name="Devon Example",
            applicant_id=tenant.id, source="confirm",
        )
    late = await _attribute(db, org, user, D(2026, 7, 1), "Devon Example")
    assert late.applicant_id == active.id and late.attribution_source == "auto_alias"
    old = await _attribute(db, org, user, D(2025, 7, 1), "Devon Example")
    assert old.applicant_id == ex.id and old.attribution_source == "auto_alias"


@pytest.mark.asyncio
async def test_roster_loads_ended_tenants_and_is_not_cut_at_one_page(db: AsyncSession, ids: Ids, monkeypatch: pytest.MonkeyPatch):
    org, user = ids
    monkeypatch.setattr(attribution_helpers, "ROSTER_PAGE_SIZE", 2)
    for i in range(4):
        await _tenant(db, org, user, f"Tenant {i}", lease=LEASE)
    await _tenant(db, org, user, "Gone", lease=LEASE, ended_on=D(2026, 1, 31))
    roster = await get_tenant_roster(db, organization_id=org, user_id=user)
    assert len(roster) == 5 and len({a.id for a in roster}) == 5


@pytest.mark.asyncio
async def test_sync_loads_the_roster_once_per_batch(db: AsyncSession, ids: Ids):
    org, user = ids
    await _tenant(db, org, user, lease=LEASE)
    rows = [await _txn(db, org, user, D(2026, 3, i + 1)) for i in range(3)]
    for row in rows:
        row.description = f"Zelle payment from {NAME} 123"
    with patch.object(
        plaid_rent_attribution.plaid_transaction_repo, "list_untriaged_income",
        AsyncMock(return_value=rows),
    ), patch.object(
        plaid_rent_attribution, "get_tenant_roster",
        wraps=plaid_rent_attribution.get_tenant_roster,
    ) as load, patch(RECEIPT, new_callable=AsyncMock):
        filed = await plaid_rent_attribution.attribute_untriaged_income(db, organization_id=org)
    assert filed == 3
    assert load.await_count == 1

"""Auto-attribution candidates are active tenants only (ended tenants excluded).

Covers the name-match pass, the learned-alias pass, the lease-end boundary and
rosters larger than one repository page.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import payer_alias_repo
from app.services.transactions import attribution_helpers
from app.services.transactions.attribution_helpers import _get_lease_signed_applicants
from app.services.transactions.attribution_service import maybe_attribute_payment

def _today() -> _dt.date:
    return _dt.date.today()

RECEIPT = "app.services.transactions.attribution_service.receipt_service.create_pending_receipt_in_session"


async def _tenant(db, org_id, user_id, name, *, ends_on=None, ended_at=None):
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        stage="lease_signed", legal_name=name, tenant_ended_at=ended_at,
    )
    db.add(applicant)
    await db.flush()
    if ends_on is not None:
        db.add(SignedLease(
            user_id=user_id, organization_id=org_id, applicant_id=applicant.id,
            kind="imported", status="active",
            starts_on=_today() - _dt.timedelta(days=400), ends_on=ends_on,
        ))
        await db.flush()
    return applicant


async def _txn(db, org_id, user_id, payer):
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        transaction_date=_today(), tax_year=_today().year, amount="1600.00",
        transaction_type="income", category="uncategorized", status="approved",
        is_manual=False, payer_name=payer,
    )
    db.add(txn)
    await db.flush()
    return txn


async def _attribute(db, org_id, user_id, txn, payer):
    with patch(RECEIPT, new_callable=AsyncMock):
        await maybe_attribute_payment(
            db, txn=txn, payer_name=payer, organization_id=org_id, user_id=user_id,
        )


@pytest.mark.asyncio
async def test_active_tenant_still_auto_attributed(db: AsyncSession):
    org, user = uuid.uuid4(), uuid.uuid4()
    tenant = await _tenant(db, org, user, "Ada Lovelace", ends_on=_today() + _dt.timedelta(days=200))
    txn = await _txn(db, org, user, "Ada Lovelace")
    await _attribute(db, org, user, txn, "Ada Lovelace")
    assert txn.applicant_id == tenant.id
    assert txn.attribution_source == "auto_exact"


@pytest.mark.asyncio
async def test_manually_ended_tenant_not_auto_attributed(db: AsyncSession):
    org, user = uuid.uuid4(), uuid.uuid4()
    await _tenant(
        db, org, user, "Ada Lovelace",
        ended_at=_dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(days=30),
    )
    txn = await _txn(db, org, user, "Ada Lovelace")
    await _attribute(db, org, user, txn, "Ada Lovelace")
    assert txn.applicant_id is None


@pytest.mark.asyncio
async def test_lease_expired_tenant_not_auto_attributed(db: AsyncSession):
    org, user = uuid.uuid4(), uuid.uuid4()
    await _tenant(db, org, user, "Ada Lovelace", ends_on=_today() - _dt.timedelta(days=1))
    txn = await _txn(db, org, user, "Ada Lovelace")
    await _attribute(db, org, user, txn, "Ada Lovelace")
    assert txn.applicant_id is None


@pytest.mark.asyncio
async def test_lease_ending_today_is_still_active(db: AsyncSession):
    org, user = uuid.uuid4(), uuid.uuid4()
    tenant = await _tenant(db, org, user, "Ada Lovelace", ends_on=_today())
    txn = await _txn(db, org, user, "Ada Lovelace")
    await _attribute(db, org, user, txn, "Ada Lovelace")
    assert txn.applicant_id == tenant.id


@pytest.mark.asyncio
async def test_same_name_ended_tenant_does_not_make_active_match_ambiguous(db: AsyncSession):
    org, user = uuid.uuid4(), uuid.uuid4()
    await _tenant(db, org, user, "Ada Lovelace", ends_on=_today() - _dt.timedelta(days=30))
    active = await _tenant(db, org, user, "Ada Lovelace", ends_on=_today() + _dt.timedelta(days=200))
    txn = await _txn(db, org, user, "Ada Lovelace")
    await _attribute(db, org, user, txn, "Ada Lovelace")
    assert txn.applicant_id == active.id


@pytest.mark.asyncio
async def test_learned_alias_to_ended_tenant_not_auto_attributed(db: AsyncSession):
    org, user = uuid.uuid4(), uuid.uuid4()
    ended = await _tenant(db, org, user, "Prince Kapoor", ends_on=_today() - _dt.timedelta(days=1))
    await payer_alias_repo.upsert(
        db, user_id=user, organization_id=org,
        payer_name="Tushar Kapoor", applicant_id=ended.id, source="manual_link",
    )
    txn = await _txn(db, org, user, "Tushar Kapoor")
    await _attribute(db, org, user, txn, "Tushar Kapoor")
    assert txn.applicant_id is None


@pytest.mark.asyncio
async def test_candidates_not_truncated_at_one_page(db: AsyncSession, monkeypatch):
    monkeypatch.setattr(attribution_helpers, "_PAGE_SIZE", 2)
    org, user = uuid.uuid4(), uuid.uuid4()
    for i in range(5):
        await _tenant(db, org, user, f"Tenant {i}", ends_on=_today() + _dt.timedelta(days=200))
    await _tenant(db, org, user, "Gone Tenant", ends_on=_today() - _dt.timedelta(days=1))
    result = await _get_lease_signed_applicants(db, organization_id=org, user_id=user)
    assert sorted(a.legal_name for a in result) == [f"Tenant {i}" for i in range(5)]

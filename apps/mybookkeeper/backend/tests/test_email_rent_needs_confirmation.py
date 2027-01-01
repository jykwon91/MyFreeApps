"""Income read from an email is only proposed; income the bank reports files itself.

An email says who paid in words its sender chose, so a payer name or remembered
alias there puts the tenant on a Payment Review card and nothing more: the
payment is not approved, not on the tenant's ledger, not receipted, and no
alias is learned. The bank's own description of a synced payment still files it.
No emailed income, body or attachment, is approved until the host or the bank
says so, and none takes a counted row's place. An email's address also never
creates a property.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.email.email_types import Attachment
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.payer_alias import PayerAlias
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.rent import rent_charge_repo
from app.repositories.transactions import payer_alias_repo
from app.schemas.plaid.wire.plaid_wire_transaction import PlaidWireTransaction
from app.services.extraction.extraction_persistence import save_email_extraction
from app.services.transactions.duplicate_absorb import absorb_duplicates
from tests.test_plaid_rent_attribution import _batch, _connection, _income, _sync, _tenant

pytestmark = pytest.mark.asyncio

_PAID_ON = "2026-11-16"


def _zelle(payer: str, **extra: object) -> dict:
    return {
        "data": [{
            "document_type": "invoice", "date": _PAID_ON, "vendor": "Zelle", "payer_name": payer,
            "amount": "123.45", "description": f"Zelle from {payer}", "transaction_type": "income",
            "category": "rental_revenue", "tags": ["rental_revenue"], "confidence": "high", **extra,
        }],
        "tokens": 1,
    }


async def _email(
    db: AsyncSession, org: Organization, user: User, result: dict, *,
    sender: str = "alerts@zellepay.com", attachment: bool = False,
) -> None:
    source_att = Attachment(filename="receipt.pdf", content_type="application/pdf", data=b"%PDF-1.4") if attachment else None
    await save_email_extraction(
        message_id=f"msg-{uuid.uuid4()}", subject="You received money", result=result, source_att=source_att,
        organization_id=org.id, user_id=user.id, db=db, sender_email=sender,
    )
    await db.commit()


async def _all(db: AsyncSession, model: type, org: Organization) -> list:
    result = await db.execute(
        select(model).where(model.organization_id == org.id).execution_options(populate_existing=True),
    )
    return list(result.scalars().all())


async def _assert_only_proposed(db: AsyncSession, org: Organization, tenant: Applicant) -> Transaction:
    [row] = await _all(db, Transaction, org)
    assert row.status == "unverified"
    assert row.applicant_id is None
    assert row.attribution_source is None
    [card] = await _all(db, RentAttributionReviewQueue, org)
    assert (card.status, card.confidence, card.proposed_applicant_id) == ("pending", "fuzzy", tenant.id)
    assert await _all(db, PendingRentReceipt, org) == []
    assert await rent_charge_repo.list_payments_for_applicant(db, organization_id=org.id, applicant_id=tenant.id) == []
    return row


@pytest.mark.parametrize("attachment", [False, True], ids=["body", "attachment"])
@pytest.mark.parametrize("sender", ["alerts@zellepay.com", "someone@example.com"], ids=["trusted", "unknown"])
async def test_an_exact_name_in_an_email_is_only_proposed(
    db: AsyncSession, test_user: User, test_org: Organization, sender: str, attachment: bool,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")

    await _email(db, test_org, test_user, _zelle("Alex Sample"), sender=sender, attachment=attachment)

    await _assert_only_proposed(db, test_org, tenant)
    assert await _all(db, PayerAlias, test_org) == []


async def test_a_remembered_payer_in_an_email_is_only_proposed(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Parker Example")
    await payer_alias_repo.upsert(
        db, user_id=test_user.id, organization_id=test_org.id,
        payer_name="Devon Example", applicant_id=tenant.id, source="manual_link",
    )
    await db.commit()

    await _email(db, test_org, test_user, _zelle("Devon Example"))

    await _assert_only_proposed(db, test_org, tenant)
    assert len(await _all(db, PayerAlias, test_org)) == 1


@pytest.mark.parametrize("payer", ["Alex Sample", "Alex Samples"], ids=["exact", "near"])
async def test_a_name_shared_or_close_is_held_too(
    db: AsyncSession, test_user: User, test_org: Organization, payer: str,
) -> None:
    await _tenant(db, test_org, test_user, "Alex Sample")
    if payer == "Alex Sample":
        await _tenant(db, test_org, test_user, "Alex Sample")

    await _email(db, test_org, test_user, _zelle(payer))

    [row] = await _all(db, Transaction, test_org)
    assert (row.status, row.applicant_id) == ("unverified", None)


async def test_the_bank_reporting_an_emailed_payment_files_it(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    await _email(db, test_org, test_user, _zelle("Alex Sample"))

    await _sync(db, item, _batch([_income("z1", "Zelle payment from ALEX SAMPLE 10000000001")]))

    [row] = await _all(db, Transaction, test_org)
    assert row.external_id == "z1"
    assert (row.status, row.applicant_id, row.attribution_source) == ("approved", tenant.id, "auto_exact")
    [card] = await _all(db, RentAttributionReviewQueue, test_org)
    assert card.status == "confirmed"
    [receipt] = await _all(db, PendingRentReceipt, test_org)
    assert receipt.transaction_id == row.id


async def test_a_bank_payment_naming_someone_else_does_not_approve_an_emailed_one(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    await _email(db, test_org, test_user, _zelle("Alex Sample"))

    await _sync(db, item, _batch([_income("j1", "Zelle payment from JANE STRANGER 123")]))

    rows = {r.payer_name: r for r in await _all(db, Transaction, test_org)}
    assert (rows["Alex Sample"].status, rows["Alex Sample"].applicant_id) == ("unverified", None)
    assert await rent_charge_repo.list_payments_for_applicant(
        db, organization_id=test_org.id, applicant_id=tenant.id,
    ) == []
    assert await _all(db, PendingRentReceipt, test_org) == []


async def test_an_unverified_row_never_counts_as_rent_paid(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    db.add(Transaction(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
        transaction_date=_dt.date(2026, 11, 16), tax_year=2026, amount="123.45",
        transaction_type="income", category="rental_revenue", status="unverified",
        applicant_id=tenant.id, is_manual=False,
    ))
    await db.commit()

    assert await rent_charge_repo.list_payments_for_applicant(
        db, organization_id=test_org.id, applicant_id=tenant.id,
    ) == []


async def test_an_emailed_address_never_creates_a_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    await _email(db, test_org, test_user, _zelle("Jane Stranger", address="999 Nowhere Rd, Houston TX"))

    assert await _all(db, Property, test_org) == []
    [row] = await _all(db, Transaction, test_org)
    assert row.property_id is None


async def test_an_emailed_address_still_matches_a_property_on_file(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = Property(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
        name="Example St", address="100 Example St, Houston TX",
    )
    db.add(house)
    await db.commit()

    await _email(db, test_org, test_user, _zelle("Jane Stranger", address="100 Example Street, Houston TX"))

    [row] = await _all(db, Transaction, test_org)
    assert row.property_id == house.id
    assert len(await _all(db, Property, test_org)) == 1


@pytest.mark.parametrize("bank_filed_it", [True, False], ids=["tenant_known_to_bank_row", "tenant_added_later"])
async def test_folding_a_stored_bank_copy_into_a_held_row_files_it(
    db: AsyncSession, test_user: User, test_org: Organization, bank_filed_it: bool,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample") if bank_filed_it else None
    await _sync(db, item, _batch([_income("z1", "Zelle payment from ALEX SAMPLE 10000000001")]))
    tenant = tenant or await _tenant(db, test_org, test_user, "Alex Sample")
    held = Transaction(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
        transaction_date=_dt.date(2026, 11, 16), tax_year=2026, amount="123.45", vendor="Zelle",
        payer_name="Alex Sample", transaction_type="income", category="rental_revenue",
        status="unverified", is_manual=False,
    )
    db.add(held)
    db.add(RentAttributionReviewQueue(
        user_id=test_user.id, organization_id=test_org.id, transaction_id=held.id,
        proposed_applicant_id=tenant.id, confidence="fuzzy",
    ))
    await db.commit()

    await _sync(db, item, _batch())

    [row] = await rent_charge_repo.list_payments_for_applicant(
        db, organization_id=test_org.id, applicant_id=tenant.id,
    )
    assert (row.id, row.status, row.external_id) == (held.id, "approved", "z1")
    cards = await _all(db, RentAttributionReviewQueue, test_org)
    assert [c.status for c in cards if c.transaction_id == held.id] == ["confirmed"]
    assert len(await _all(db, PendingRentReceipt, test_org)) == 1


def _bank(day: int, transaction_id: str) -> PlaidWireTransaction:
    return PlaidWireTransaction(
        transaction_id=transaction_id, account_id="plaid-checking", amount=-Decimal("123.45"),
        date=_dt.date(2026, 11, day), name="Zelle payment from ALEX SAMPLE 10000000001", pending=False,
    )


def _row(org: Organization, user: User, **extra: object) -> Transaction:
    return Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, transaction_date=_dt.date(2026, 11, 16),
        tax_year=2026, amount="123.45", vendor="Zelle", transaction_type="income", is_manual=False,
        **{"category": "rental_revenue", **extra},
    )


def _payout(**extra: object) -> dict:
    result = _zelle("x")
    result["data"][0].update(vendor="Airbnb", payer_name=None, channel="airbnb", description="Airbnb payout", **extra)
    return result


def _airbnb_listings(*houses: Property) -> object:
    return patch(
        "app.services.transactions.airbnb_payout_attribution.listing_repo.list_by_channel",
        AsyncMock(return_value=[SimpleNamespace(property_id=h.id, title="Cozy", id=uuid.uuid4()) for h in houses]),
    )


async def _house(db: AsyncSession, org: Organization, user: User) -> Property:
    house = Property(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name="Example St",
        address="100 Example St, Houston TX",
    )
    db.add(house)
    await db.commit()
    return house


async def _live(db: AsyncSession, org: Organization) -> list[Transaction]:
    return [row for row in await _all(db, Transaction, org) if row.deleted_at is None]


@pytest.mark.parametrize("attachment", [False, True], ids=["body", "attachment"])
@pytest.mark.parametrize("sender", ["alerts@zellepay.com", "someone@example.com"], ids=["trusted", "unknown"])
@pytest.mark.parametrize("kind", ["unknown_payer", "payout", "no_payer"])
async def test_no_emailed_income_is_approved_on_its_own(
    db: AsyncSession, test_user: User, test_org: Organization, kind: str, sender: str, attachment: bool,
) -> None:
    await _tenant(db, test_org, test_user, "Alex Sample")
    house = await _house(db, test_org, test_user)
    result = {
        "unknown_payer": _zelle("Jane Stranger"), "payout": _payout(), "no_payer": _zelle("x", payer_name=None),
    }[kind]

    with _airbnb_listings(house):
        await _email(db, test_org, test_user, result, sender=sender, attachment=attachment)

    [row] = await _all(db, Transaction, test_org)
    assert (row.status, row.property_id) == ("unverified", None)


async def test_an_emailed_expense_attachment_is_still_booked(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    bill = _zelle("x", payer_name=None, transaction_type="expense", category="maintenance", tags=["maintenance"])
    bill["data"][0]["vendor"] = "Example Plumbing"

    await _email(db, test_org, test_user, bill, sender="someone@example.com", attachment=True)

    [row] = await _all(db, Transaction, test_org)
    assert (row.transaction_type, row.status) == ("expense", "approved")


@pytest.mark.parametrize("attachment", [False, True], ids=["body", "attachment"])
@pytest.mark.parametrize("bank_first", [False, True], ids=["email_first", "bank_first"])
async def test_a_payout_the_bank_reports_counts_and_is_filed_to_its_property(
    db: AsyncSession, test_user: User, test_org: Organization, bank_first: bool, attachment: bool,
) -> None:
    item = await _connection(db, test_org, test_user)
    house = await _house(db, test_org, test_user)
    bank = _batch([_income("a1", "AIRBNB PAYMENTS")])

    with _airbnb_listings(house):
        if bank_first:
            await _sync(db, item, bank)
        await _email(
            db, test_org, test_user, _payout(date="2026-11-15"), sender="someone@example.com", attachment=attachment,
        )
        await _sync(db, item, _batch() if bank_first else bank)

    [row] = await _live(db, test_org)
    assert (row.status, row.external_id, row.property_id) == ("approved", "a1", house.id)
    assert [c.status for c in await _all(db, RentAttributionReviewQueue, test_org)] == ["confirmed"]


async def test_a_payout_the_bank_reports_counts_while_its_property_is_still_asked(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    with _airbnb_listings():
        await _email(db, test_org, test_user, _payout(), attachment=True)
        await _sync(db, item, _batch([_income("a1", "AIRBNB PAYMENTS")]))

    [row] = await _live(db, test_org)
    assert (row.status, row.property_id) == ("approved", None)
    assert [c.status for c in await _all(db, RentAttributionReviewQueue, test_org)] == ["pending"]


@pytest.mark.parametrize("bank_first", [False, True], ids=["email_first", "bank_first"])
@pytest.mark.parametrize("payer", ["Jane Stranger", "Alex Samples"], ids=["unknown", "near"])
async def test_bank_money_counts_whoever_sent_it(
    db: AsyncSession, test_user: User, test_org: Organization, payer: str, bank_first: bool,
) -> None:
    item = await _connection(db, test_org, test_user)
    await _tenant(db, test_org, test_user, "Alex Sample")
    bank = _batch([_income("p1", f"Zelle payment from {payer.upper()} 10000000001")])

    if bank_first:
        await _sync(db, item, bank)
    await _email(db, test_org, test_user, _zelle(payer, date="2026-11-12"), sender="someone@example.com", attachment=True)
    await _sync(db, item, _batch() if bank_first else bank)

    [row] = await _live(db, test_org)
    assert (row.status, row.external_id, row.applicant_id) == ("approved", "p1", None)
    open_cards = [c for c in await _all(db, RentAttributionReviewQueue, test_org) if c.status == "pending"]
    assert [c.transaction_id for c in open_cards] == [row.id]
    assert await _all(db, PendingRentReceipt, test_org) == []


async def test_rent_emailed_without_a_payer_is_filed_by_the_name_the_bank_gives(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    name = "Zelle payment from ALEX SAMPLE 10000000001"
    await _email(db, test_org, test_user, _zelle("x", payer_name=None, description=name), attachment=True)

    await _sync(db, item, _batch([_income("z1", name)]))

    [row] = await _live(db, test_org)
    assert (row.status, row.applicant_id, row.payer_name) == ("approved", tenant.id, "Alex Sample")


async def test_a_card_the_host_rejected_is_not_reopened_by_the_bank(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    await _tenant(db, test_org, test_user, "Alex Sample")
    await _email(db, test_org, test_user, _zelle("Alex Sample"))
    [card] = await _all(db, RentAttributionReviewQueue, test_org)
    card.status = "rejected"
    await db.commit()

    await _sync(db, item, _batch([_bank(16, "z1")]))

    [row] = await _live(db, test_org)
    assert (row.status, row.applicant_id) == ("unverified", None)


@pytest.mark.parametrize("attachment", [False, True], ids=["body", "attachment"])
async def test_an_email_cannot_take_a_counted_bank_payment_s_place(
    db: AsyncSession, test_user: User, test_org: Organization, attachment: bool,
) -> None:
    item = await _connection(db, test_org, test_user)
    house = await _house(db, test_org, test_user)
    await _sync(db, item, _batch([_income("b1", "ACME PAYROLL")]))
    emailed = _zelle("x", payer_name=None, address=house.address, date="2026-11-14")
    emailed["data"][0]["vendor"] = "Somebody Else"

    await _email(db, test_org, test_user, emailed, sender="someone@example.com", attachment=attachment)

    rows = {row.external_id: row for row in await _live(db, test_org)}
    assert rows["b1"].status == "approved"
    assert rows[None].status == "needs_review"


async def test_an_emailed_expense_cannot_take_counted_income_s_place(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    house = await _house(db, test_org, test_user)
    await _sync(db, item, _batch([_income("b1", "ACME PAYROLL")]))
    bill = _zelle(
        "x", payer_name=None, address=house.address, transaction_type="expense",
        category="maintenance", tags=["maintenance"],
    )
    bill["data"][0]["vendor"] = "Example Plumbing"

    await _email(db, test_org, test_user, bill, sender="someone@example.com", attachment=True)

    rows = {row.external_id: row for row in await _live(db, test_org)}
    assert (rows["b1"].transaction_type, rows["b1"].status) == ("income", "approved")
    assert (rows[None].transaction_type, rows[None].status) == ("expense", "needs_review")


async def test_weekly_rent_emailed_then_reported_by_the_bank_is_all_filed(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")

    for day in (9, 16):
        await _email(db, test_org, test_user, _zelle("Alex Sample", date=f"2026-11-{day:02d}"))
        await _sync(db, item, _batch([_bank(day, f"w{day}")]))

    paid = await rent_charge_repo.list_payments_for_applicant(db, organization_id=test_org.id, applicant_id=tenant.id)
    assert [(r.status, r.external_id) for r in paid] == [("approved", "w9"), ("approved", "w16")]


async def test_an_earlier_dated_email_cannot_pull_a_bank_payment_out_of_the_books(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    await _sync(db, item, _batch([_bank(16, "z1")]))

    await _email(db, test_org, test_user, _zelle("Alex Sample", date="2026-11-12"), sender="someone@example.com")
    await _sync(db, item, _batch())

    [row] = await rent_charge_repo.list_payments_for_applicant(db, organization_id=test_org.id, applicant_id=tenant.id)
    assert row.status == "approved"
    assert [c.status for c in await _all(db, RentAttributionReviewQueue, test_org) if c.status == "pending"] == []


async def test_an_emailed_handle_cannot_pick_between_tenants_who_share_a_payer(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    for name, handle in (("Tenant Aaa", "a@example.com"), ("Tenant Bbb", "b@example.com")):
        tenant = await _tenant(db, test_org, test_user, name)
        await payer_alias_repo.upsert(
            db, user_id=test_user.id, organization_id=test_org.id, payer_name="Devon Example",
            applicant_id=tenant.id, source="confirm", payer_handle=handle,
        )
    await db.commit()
    await _email(db, test_org, test_user, _zelle("Devon Example", payer_handle="b@example.com"))

    await _sync(db, item, _batch([_income("h1", "Zelle payment from DEVON EXAMPLE 99881")]))

    [row] = await _all(db, Transaction, test_org)
    # The bank reported the money, so it counts; whose it is stays the host's to say.
    assert (row.status, row.applicant_id) == ("approved", None)
    [card] = await _all(db, RentAttributionReviewQueue, test_org)
    assert card.status == "pending"
    assert await _all(db, PendingRentReceipt, test_org) == []


async def test_a_payout_held_as_a_possible_duplicate_is_not_approved_by_its_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = Property(id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id, name="H", address="1 A St")
    db.add(house)
    await db.commit()
    listing = SimpleNamespace(property_id=house.id, title="Cozy", id=uuid.uuid4())

    with patch(
        "app.services.transactions.airbnb_payout_attribution.listing_repo.list_by_channel",
        AsyncMock(return_value=[listing]),
    ):
        for amount in ("50.00", "900.00"):
            payout = _zelle("x")
            payout["data"][0].update(vendor="Airbnb", payer_name=None, channel="airbnb", amount=amount)
            await _email(db, test_org, test_user, payout, sender="someone@example.com")

    rows = {str(r.amount): r.status for r in await _all(db, Transaction, test_org)}
    assert rows["900.00"] == "needs_review"


async def test_keeping_a_held_row_files_it_as_the_rent_its_copy_was(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    keep = _row(test_org, test_user, status="unverified", category="business_income")
    linked = _row(test_org, test_user, status="approved", applicant_id=tenant.id, attribution_source="manual")
    db.add_all([keep, linked])
    await db.commit()

    await absorb_duplicates(db, keep, [linked])

    assert (keep.status, keep.category, keep.applicant_id) == ("approved", "rental_revenue", tenant.id)


async def test_keeping_a_held_row_leaves_a_personal_transfer_one(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    keep = _row(test_org, test_user, status="unverified")
    linked = _row(test_org, test_user, status="approved", applicant_id=tenant.id, attribution_source="manual")
    personal = _row(
        test_org, test_user, status="personal_transfer", status_before_personal_transfer="approved",
    )
    db.add_all([keep, linked, personal])
    await db.commit()

    await absorb_duplicates(db, keep, [linked, personal])

    assert keep.status == "personal_transfer"

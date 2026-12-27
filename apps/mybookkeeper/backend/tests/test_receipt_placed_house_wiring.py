"""A payment placed under a house gets that house's receipt, end to end.

Two overlapping leases at two houses both hold the payment date. The receipt row
(lease and period), the address and filed-under lease the PDF uses at send time, and
the preview all follow the house the payment is placed under; re-placing the payment
moves an unsent receipt with it and never touches a sent one. Dates are fixed.
"""
import datetime as _dt
import uuid
from decimal import Decimal
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases import receipt_send_service, receipt_service
from app.services.leases.exceptions import ReceiptRefiledError
from app.services.leases.receipt_service import create_pending_receipt_in_session, preview_receipt_pdf
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.schemas.transactions.transaction_property_split_request import TransactionPropertySplitRequest
from app.services.transactions import property_split_service, transaction_service
from app.services.transactions.attribution_service import confirm_review

D = _dt.date
_CREATED = _dt.datetime(2025, 1, 1, tzinfo=_dt.timezone.utc)
PAID = D(2025, 7, 1)


@pytest.fixture
def ids() -> tuple[uuid.UUID, uuid.UUID]:
    return uuid.uuid4(), uuid.uuid4()


def _session_factory(db: AsyncSession):
    @asynccontextmanager
    async def factory():
        yield db
    return factory


class Setup(SimpleNamespace):
    first: Property
    second: Property
    earlier: SignedLease
    later: SignedLease
    applicant: Applicant
    txn: Transaction


async def _setup(db: AsyncSession, ids, placed: str | None) -> Setup:
    org, user = ids
    db.add(User(
        id=user, email=f"host-{user.hex[:6]}@example.com", hashed_password="h",
        is_active=True, is_superuser=False, is_verified=True,
    ))
    first, second = (
        Property(id=uuid.uuid4(), organization_id=org, user_id=user, name=name, address=f"1 {name} Street")
        for name in ("First", "Second")
    )
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed",
        legal_name="Sam Rivera", contact_email="sam@example.com",
    )
    db.add_all([first, second, applicant])
    await db.flush()
    # The earlier lease ends mid-month, so its period differs from the later lease's.
    earlier, later = (
        SignedLease(
            id=uuid.uuid4(), user_id=user, organization_id=org, applicant_id=applicant.id,
            property_id=house.id, kind="imported", status="active", starts_on=starts, ends_on=ends,
            created_at=_CREATED + _dt.timedelta(days=offset),
        )
        for house, starts, ends, offset in (
            (first, D(2025, 1, 1), D(2025, 7, 15), 10), (second, D(2025, 6, 1), D(2026, 5, 31), 0),
        )
    )
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org, user_id=user, transaction_date=PAID, tax_year=2025,
        amount="1500.00", transaction_type="income", category="rental_revenue", status="approved",
        is_manual=False, applicant_id=applicant.id,
        property_id={"first": first.id, "second": second.id, None: None}[placed],
    )
    db.add_all([earlier, later, txn])
    await db.flush()
    return Setup(first=first, second=second, earlier=earlier, later=later, applicant=applicant, txn=txn)


async def _receipt(db: AsyncSession, ids, txn: Transaction):
    await create_pending_receipt_in_session(
        db, transaction_id=txn.id, applicant_id=txn.applicant_id, user_id=ids[1], organization_id=ids[0],
    )
    return await pending_rent_receipt_repo.get_by_transaction_id(db, txn.id, ids[0])


async def test_the_pending_receipt_follows_the_placed_house(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")

    receipt = await _receipt(db, ids, s.txn)

    assert receipt.signed_lease_id == s.earlier.id
    assert (receipt.period_start_date, receipt.period_end_date) == (D(2025, 7, 1), D(2025, 7, 15))


async def test_an_unplaced_payment_gets_the_later_starting_lease(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, None)

    receipt = await _receipt(db, ids, s.txn)

    assert receipt.signed_lease_id == s.later.id
    assert (receipt.period_start_date, receipt.period_end_date) == (D(2025, 7, 1), D(2025, 7, 31))


async def test_the_send_context_takes_address_and_lease_from_the_placed_house(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    receipt = await _receipt(db, ids, s.txn)
    integration = SimpleNamespace()

    with patch.object(receipt_send_service, "AsyncSessionLocal", _session_factory(db)), \
            patch.object(receipt_send_service.integration_repo, "get_by_org_and_provider",
                         AsyncMock(return_value=integration)), \
            patch.object(receipt_send_service, "receipt_gmail_state", return_value="ready"):
        ctx = await receipt_send_service._load_context(
            transaction_id=s.txn.id, organization_id=ids[0], user_id=ids[1],
        )

    assert (ctx.property_address, ctx.lease_id) == (s.first.address, s.earlier.id)
    assert ctx.receipt.signed_lease_id == receipt.signed_lease_id == s.earlier.id


async def test_the_preview_names_the_placed_house(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    pdf = MagicMock(return_value=b"%PDF")

    with patch.object(receipt_service, "AsyncSessionLocal", _session_factory(db)), \
            patch.object(receipt_service, "generate_receipt_pdf", pdf):
        await preview_receipt_pdf(
            transaction_id=s.txn.id, organization_id=ids[0], user_id=ids[1],
            period_start=PAID, period_end=PAID, payment_method=None, today=D(2025, 8, 1),
        )

    assert pdf.call_args.args[0].property_address == s.first.address


def _ctx(ids) -> RequestContext:
    return RequestContext(organization_id=ids[0], user_id=ids[1], org_role=OrgRole.OWNER)


async def _mark(db: AsyncSession, receipt, status: str) -> None:
    """Put the receipt in a send state; a claimed row also records its claim."""
    receipt.status = status
    if status == "sending":
        receipt.send_message_id, receipt.send_claimed_at = "<m@x>", _CREATED
        receipt.sender_gmail_address = "host@example.com"
    await db.flush()


async def _replace(db: AsyncSession, ids, s: Setup, house: Property) -> None:
    with patch.object(transaction_service, "unit_of_work", _session_factory(db)):
        await transaction_service.update_transaction(_ctx(ids), s.txn.id, {"property_id": house.id})


async def test_re_placing_a_payment_moves_its_unsent_receipt(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    assert receipt.signed_lease_id == s.later.id

    await _replace(db, ids, s, s.first)

    assert receipt.signed_lease_id == s.earlier.id
    assert (receipt.period_start_date, receipt.period_end_date) == (D(2025, 7, 1), D(2025, 7, 15))


async def _queued(db: AsyncSession, ids, s: Setup) -> RentAttributionReviewQueue:
    s.txn.applicant_id = None
    review = RentAttributionReviewQueue(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], transaction_id=s.txn.id,
        proposed_applicant_id=s.applicant.id, confidence="fuzzy", status="pending",
    )
    db.add(review)
    await db.flush()
    return review


async def _confirm(db: AsyncSession, ids, s: Setup, review, house: Property) -> None:
    with patch("app.services.transactions.attribution_service.unit_of_work", _session_factory(db)):
        await confirm_review(
            review_id=review.id, organization_id=ids[0], user_id=ids[1],
            applicant_id=s.applicant.id, property_id=house.id,
        )


async def test_a_pick_in_the_same_request_wins_over_the_house_already_set(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "second")
    review = await _queued(db, ids, s)

    await _confirm(db, ids, s, review, s.first)

    receipt = await pending_rent_receipt_repo.get_by_transaction_id(db, s.txn.id, ids[0])
    assert (s.txn.property_id, receipt.signed_lease_id) == (s.first.id, s.earlier.id)


async def test_a_pick_re_places_an_already_attributed_payment_and_its_receipt(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    review = await _queued(db, ids, s)
    s.txn.applicant_id = s.applicant.id

    await _confirm(db, ids, s, review, s.first)

    assert (s.txn.property_id, receipt.signed_lease_id) == (s.first.id, s.earlier.id)


async def test_a_pick_for_a_house_the_tenant_never_leased_is_refused(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, None)
    elsewhere = Property(id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], name="Elsewhere")
    db.add(elsewhere)
    review = await _queued(db, ids, s)

    with pytest.raises(ValueError, match="does not hold a lease on the payment date"):
        await _confirm(db, ids, s, review, elsewhere)


async def test_a_pick_inside_a_grace_window_is_allowed_with_one_house(db: AsyncSession, ids) -> None:
    """A deposit a few days before the lease starts is still that house's rent."""
    s = await _setup(db, ids, None)
    s.txn.transaction_date = D(2024, 12, 20)
    review = await _queued(db, ids, s)

    await _confirm(db, ids, s, review, s.first)

    assert s.txn.property_id == s.first.id


async def test_a_pick_for_a_split_payment_is_refused(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, None)
    s.txn.property_splits.extend([
        TransactionPropertySplit(property_id=s.first.id, amount=Decimal("750.00")),
        TransactionPropertySplit(property_id=s.second.id, amount=Decimal("750.00")),
    ])
    await db.flush()
    review = await _queued(db, ids, s)

    with pytest.raises(ValueError, match="split across houses"):
        await _confirm(db, ids, s, review, s.first)

    assert s.txn.property_id is None


@pytest.mark.parametrize("status", ["sent", "sending"])
async def test_picking_the_house_a_payment_is_already_at_is_fine_after_the_receipt_is_sent(
    db: AsyncSession, ids, status: str,
) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, status)
    review = await _queued(db, ids, s)
    s.txn.applicant_id = s.applicant.id

    await _confirm(db, ids, s, review, s.second)

    assert (s.txn.property_id, receipt.signed_lease_id, receipt.status) == (s.second.id, s.later.id, status)


async def test_an_edit_that_keeps_the_house_is_fine_after_the_receipt_is_sent(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, "sent")

    await _replace(db, ids, s, s.second)

    assert s.txn.property_id == s.second.id


async def test_changing_the_payment_date_moves_its_unsent_receipt_period(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    assert (receipt.period_start_date, receipt.period_end_date) == (D(2025, 7, 1), D(2025, 7, 31))

    with patch.object(transaction_service, "unit_of_work", _session_factory(db)):
        await transaction_service.update_transaction(_ctx(ids), s.txn.id, {"transaction_date": D(2025, 8, 20)})

    assert (receipt.period_start_date, receipt.period_end_date) == (D(2025, 8, 1), D(2025, 8, 31))


async def _split(db: AsyncSession, ids, s: Setup) -> None:
    request = TransactionPropertySplitRequest(even_across=[s.first.id, s.second.id])
    with patch.object(property_split_service, "unit_of_work", _session_factory(db)):
        await property_split_service.set_split(_ctx(ids), s.txn.id, request)


async def test_splitting_a_payment_moves_its_unsent_receipt_to_the_best_lease(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    receipt = await _receipt(db, ids, s.txn)
    assert receipt.signed_lease_id == s.earlier.id

    await _split(db, ids, s)

    assert (s.txn.property_id, receipt.signed_lease_id) == (None, s.later.id)


async def test_the_receipt_write_skips_a_receipt_a_send_claimed_meanwhile(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, "sending")

    written = await pending_rent_receipt_repo.set_applicant_lease_and_period_if_pending(
        db, receipt_id=receipt.id, organization_id=ids[0], applicant_id=receipt.applicant_id,
        signed_lease_id=s.earlier.id, period_start_date=PAID, period_end_date=PAID,
    )

    assert not written
    assert receipt.signed_lease_id == s.later.id


@pytest.mark.parametrize("status", ["sent", "sending"])
async def test_re_placing_a_payment_leaves_a_sent_receipt_alone(db: AsyncSession, ids, status: str) -> None:
    """Fixing a wrong house always saves; the receipt already sent stays the record of what was sent."""
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, status)

    await _replace(db, ids, s, s.first)

    assert s.txn.property_id == s.first.id
    assert (receipt.signed_lease_id, receipt.status) == (s.later.id, status)
    assert (receipt.period_start_date, receipt.period_end_date) == (D(2025, 7, 1), D(2025, 7, 31))


@pytest.mark.parametrize("status", ["sent", "sending"])
async def test_a_pick_files_the_payment_under_the_new_house_after_the_receipt_is_sent(
    db: AsyncSession, ids, status: str,
) -> None:
    s = await _setup(db, ids, "second")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, status)
    review = await _queued(db, ids, s)
    s.txn.applicant_id = s.applicant.id

    await _confirm(db, ids, s, review, s.first)

    assert (s.txn.property_id, receipt.signed_lease_id, receipt.status) == (s.first.id, s.later.id, status)


async def test_splitting_a_payment_saves_after_its_receipt_is_sent(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, "sent")

    await _split(db, ids, s)

    assert [share.property_id for share in s.txn.property_splits] != []
    assert (s.txn.property_id, receipt.signed_lease_id, receipt.status) == (None, s.earlier.id, "sent")


async def test_re_balancing_a_split_saves_after_its_receipt_is_sent(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, None)
    receipt = await _receipt(db, ids, s.txn)
    await _split(db, ids, s)
    await _mark(db, receipt, "sent")
    request = TransactionPropertySplitRequest(shares=[
        {"property_id": s.first.id, "amount": Decimal("1000.00")},
        {"property_id": s.second.id, "amount": Decimal("500.00")},
    ])

    with patch.object(property_split_service, "unit_of_work", _session_factory(db)):
        await property_split_service.set_split(_ctx(ids), s.txn.id, request)

    assert sorted(share.amount for share in s.txn.property_splits) == [Decimal("500.00"), Decimal("1000.00")]


async def test_a_personal_scope_switch_saves_after_its_receipt_is_sent(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    receipt = await _receipt(db, ids, s.txn)
    await _mark(db, receipt, "sent")

    with patch.object(transaction_service, "unit_of_work", _session_factory(db)):
        await transaction_service.update_transaction(_ctx(ids), s.txn.id, {"transaction_scope": "personal"})

    assert (s.txn.transaction_scope, s.txn.property_id, receipt.status) == ("personal", None, "sent")


async def test_changing_the_tenant_moves_its_unsent_receipt_to_the_new_tenants_lease(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    receipt = await _receipt(db, ids, s.txn)
    other = Applicant(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], stage="lease_signed",
        legal_name="Pat Lee", contact_email="pat@example.com",
    )
    db.add(other)
    await db.flush()
    lease = SignedLease(
        id=uuid.uuid4(), user_id=ids[1], organization_id=ids[0], applicant_id=other.id, property_id=s.first.id,
        kind="imported", status="active", starts_on=D(2025, 6, 1), ends_on=D(2026, 5, 31), created_at=_CREATED,
    )
    db.add(lease)
    await db.flush()
    assert receipt.signed_lease_id == s.earlier.id

    with patch.object(transaction_service, "unit_of_work", _session_factory(db)):
        await transaction_service.update_transaction(_ctx(ids), s.txn.id, {"applicant_id": other.id})

    assert receipt.signed_lease_id == lease.id


class _Stop(Exception):
    pass


async def _send_until_the_pdf(db: AsyncSession, ids, s: Setup, ctx_house, *, automatic: bool):
    """Run send_receipt to the point it builds the PDF; returns what the PDF was built with."""
    receipt = await pending_rent_receipt_repo.get_by_transaction_id(db, s.txn.id, ids[0])
    ctx = SimpleNamespace(
        receipt=receipt, property_id=ctx_house, applicant_id=s.txn.applicant_id, integration=SimpleNamespace(), lease_id=s.earlier.id,
        tenant_name="Sam", tenant_email="sam@example.com", property_address="1 First Street",
        landlord_name="Host",
    )
    pdf = MagicMock(side_effect=_Stop)
    with patch.object(receipt_send_service, "_load_context", AsyncMock(return_value=ctx)), \
            patch.object(receipt_send_service, "unit_of_work", _session_factory(db)), \
            patch.object(receipt_send_service.gmail_mailbox, "ensure_gmail_address", AsyncMock(return_value="h@x.com")), \
            patch.object(receipt_send_service, "generate_receipt_pdf", pdf), \
            patch.object(receipt_send_service, "discard_attempt", AsyncMock()), \
            pytest.raises(_Stop):
        await receipt_send_service.send_receipt(
            transaction_id=s.txn.id, organization_id=ids[0], user_id=ids[1],
            period_start=D(2025, 1, 1), period_end=D(2025, 1, 31), payment_method=None,
            today=D(2025, 8, 1), automatic=automatic,
        )
    return pdf.call_args.args[0]


async def test_an_automatic_send_uses_the_period_on_the_claimed_row_not_the_sweeps_list(
    db: AsyncSession, ids,
) -> None:
    s = await _setup(db, ids, "first")
    await _receipt(db, ids, s.txn)

    data = await _send_until_the_pdf(db, ids, s, s.first.id, automatic=True)

    assert (data.period_start, data.period_end) == (D(2025, 7, 1), D(2025, 7, 15))


async def test_a_manual_send_uses_the_period_the_host_chose(db: AsyncSession, ids) -> None:
    s = await _setup(db, ids, "first")
    await _receipt(db, ids, s.txn)

    data = await _send_until_the_pdf(db, ids, s, s.first.id, automatic=False)

    assert (data.period_start, data.period_end) == (D(2025, 1, 1), D(2025, 1, 31))


@pytest.mark.parametrize("automatic", [True, False])
async def test_a_send_prepared_for_another_house_is_not_claimed(db: AsyncSession, ids, automatic: bool) -> None:
    """The payment moved after the address was read: the claim is abandoned, nothing is generated."""
    s = await _setup(db, ids, "first")
    receipt = await _receipt(db, ids, s.txn)
    pdf = MagicMock()
    ctx = SimpleNamespace(
        receipt=receipt, property_id=s.second.id, applicant_id=s.txn.applicant_id, integration=SimpleNamespace(), lease_id=s.later.id,
    )

    with patch.object(receipt_send_service, "_load_context", AsyncMock(return_value=ctx)), \
            patch.object(receipt_send_service, "unit_of_work", _session_factory(db)), \
            patch.object(receipt_send_service.gmail_mailbox, "ensure_gmail_address", AsyncMock(return_value="h@x.com")), \
            patch.object(receipt_send_service, "generate_receipt_pdf", pdf), \
            pytest.raises(ReceiptRefiledError):
        await receipt_send_service.send_receipt(
            transaction_id=s.txn.id, organization_id=ids[0], user_id=ids[1],
            period_start=PAID, period_end=PAID, payment_method=None, today=D(2025, 8, 1), automatic=automatic,
        )

    pdf.assert_not_called()

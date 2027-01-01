"""Every dated, nonzero item read from an email leaves a payment proof, and booking is unchanged."""
import logging
import uuid
from datetime import date
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_active_user
from app.core.context import RequestContext
from app.core.permissions import current_org_member
from app.db.session import get_db
from app.main import app
from app.models.classification.classification_rule import ClassificationRule
from app.models.documents.document import Document
from app.models.email.email_payment_proof import EmailPaymentProof
from app.models.email.email_types import Attachment
from app.models.extraction.extraction import Extraction
from app.models.extraction.extraction_types import ExtractionData
from app.models.organization.organization_member import OrgRole
from app.models.system.audit_log import AuditLog
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_document import TransactionDocument
from app.models.user.user import User
from app.repositories import email_payment_proof_repo
from tests.email_payment_proof_seed import read_email, seed_org_user, utility_bill, zelle_payment

_PERSISTENCE = "app.services.extraction.extraction_persistence"


async def _proofs(db: AsyncSession, org_id: uuid.UUID) -> list[EmailPaymentProof]:
    result = await db.execute(
        select(EmailPaymentProof)
        .where(EmailPaymentProof.organization_id == org_id)
        .order_by(EmailPaymentProof.created_at)
    )
    return list(result.scalars().all())


async def _transactions(db: AsyncSession, org_id: uuid.UUID) -> list[Transaction]:
    result = await db.execute(select(Transaction).where(Transaction.organization_id == org_id))
    return list(result.scalars().all())


@pytest.mark.asyncio
async def test_bill_in_the_email_body(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, utility_bill(), message_id="m1", sender="bills@mail.example.com")

    [proof] = await _proofs(db, org_id)
    [txn] = await _transactions(db, org_id)
    document = await db.get(Document, proof.document_id)
    assert document is not None and document.email_message_id == "m1"
    assert (proof.user_id, proof.extraction_id, proof.email_message_id) == (user_id, txn.extraction_id, "m1")
    assert (proof.amount, proof.transaction_date, proof.direction, proof.proof_kind) == (
        Decimal("111.11"), date(2031, 3, 14), "expense", "bill",
    )
    assert (proof.vendor, proof.sender_domain, proof.category) == ("Example Power", "example.com", "utilities")
    assert (proof.usage_quantity, proof.usage_unit) == (Decimal("500"), "kwh")
    assert (proof.service_period_start, proof.service_period_end) == (date(2031, 2, 5), date(2031, 3, 4))
    assert proof.dismissed_at is None
    assert proof.duplicate_of_transaction_id is None
    assert proof.created_at is not None and proof.updated_at is not None
    assert txn.extraction_id == proof.extraction_id


@pytest.mark.asyncio
async def test_payment_notification(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, zelle_payment())

    [proof] = await _proofs(db, org_id)
    assert (proof.direction, proof.proof_kind, proof.category) == ("income", "payment", "rental_revenue")
    assert (proof.payer_name, proof.payer_handle) == ("Alex Example", "alex@example.com")


@pytest.mark.asyncio
async def test_bill_in_an_attachment(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    attachment = Attachment(filename="bill.pdf", content_type="application/pdf", data=b"%PDF-1.4 bill")

    await read_email(db, org_id, user_id, utility_bill(), attachment=attachment)

    [proof] = await _proofs(db, org_id)
    document = await db.get(Document, proof.document_id)
    assert document is not None and document.file_name == "bill.pdf"
    assert proof.sender_domain is None


@pytest.mark.asyncio
async def test_payment_confirmation_with_an_amount(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, utility_bill(document_type="payment_confirmation"))

    [proof] = await _proofs(db, org_id)
    assert (proof.proof_kind, proof.direction) == ("payment", "expense")


@pytest.mark.asyncio
@pytest.mark.parametrize("overrides", [{"amount": None}, {"amount": "0.00"}, {"date": None}])
async def test_item_without_a_date_and_amount_leaves_no_proof(db: AsyncSession, overrides: dict) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, utility_bill(**overrides))

    assert await _proofs(db, org_id) == []


@pytest.mark.asyncio
async def test_each_item_of_one_email_gets_its_own_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, utility_bill(), utility_bill(vendor="Example Water", amount="33.33"))

    proofs = await _proofs(db, org_id)
    assert sorted(p.amount for p in proofs) == [Decimal("33.33"), Decimal("111.11")]
    assert len({p.document_id for p in proofs}) == 2


async def _book(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID, **fields: object) -> Transaction:
    """A row already booked, with no document and no proof."""
    row = Transaction(**{
        "organization_id": org_id, "user_id": user_id, "transaction_date": date(2031, 3, 14), "tax_year": 2031,
        "vendor": "Example Power", "amount": Decimal("111.11"), "transaction_type": "expense",
        "category": "utilities", "status": "approved", **fields,
    })
    db.add(row)
    await db.commit()
    return row


@pytest.mark.asyncio
async def test_duplicate_of_a_row_with_no_proof_is_kept_without_a_document(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    booked = await _book(db, org_id, user_id)

    for _ in range(2):  # the same email's body and attachment
        outcome = await read_email(db, org_id, user_id, utility_bill(), message_id="same")
        assert outcome.records_added == 0

    [proof] = await _proofs(db, org_id)
    assert proof.document_id is None and proof.extraction_id is None
    assert (proof.email_message_id, proof.amount, proof.category) == ("same", Decimal("111.11"), "utilities")
    assert proof.duplicate_of_transaction_id == booked.id
    assert len(await _transactions(db, org_id)) == 1


@pytest.mark.asyncio
async def test_reading_a_booked_email_again_adds_no_second_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, utility_bill(), message_id="again")
    [first] = await _proofs(db, org_id)
    outcome = await read_email(db, org_id, user_id, utility_bill(), message_id="again")

    assert outcome.records_added == 0
    assert [p.id for p in await _proofs(db, org_id)] == [first.id]


@pytest.mark.asyncio
async def test_two_payers_in_one_email_each_keep_their_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    rows = [
        await _book(
            db, org_id, user_id, vendor="Zelle", amount=Decimal("222.22"), transaction_date=date(2031, 4, 9),
            transaction_type="income", category="rental_revenue", payer_name=payer,
        )
        for payer in ("Alex Example", "Blake Example")
    ]

    await read_email(db, org_id, user_id, zelle_payment(), zelle_payment(payer_name="Blake Example"))

    proofs = await _proofs(db, org_id)
    assert {(p.payer_name, p.duplicate_of_transaction_id) for p in proofs} == {
        ("Alex Example", rows[0].id), ("Blake Example", rows[1].id),
    }


@pytest.mark.asyncio
async def test_two_vendors_in_one_email_each_keep_their_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    rows = [await _book(db, org_id, user_id, vendor=vendor) for vendor in ("Example Power", "Example Water")]

    await read_email(db, org_id, user_id, utility_bill(), utility_bill(vendor="Example Water"))

    proofs = await _proofs(db, org_id)
    assert {(p.vendor, p.duplicate_of_transaction_id) for p in proofs} == {
        ("Example Power", rows[0].id), ("Example Water", rows[1].id),
    }


@pytest.mark.asyncio
async def test_two_emails_about_one_row_with_no_document_leave_one_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    await _book(db, org_id, user_id)

    await read_email(db, org_id, user_id, utility_bill(), message_id="first")
    await read_email(db, org_id, user_id, utility_bill(), message_id="second")

    assert [p.email_message_id for p in await _proofs(db, org_id)] == ["first"]


def _receipt(vendor: str) -> ExtractionData:
    """A lower-quality source naming a property: dedup drops it for an invoiced row of the same amount."""
    return utility_bill(vendor=vendor, document_type="receipt")


@pytest.mark.asyncio
async def test_two_vendors_dropped_for_a_third_vendors_uploaded_row_each_keep_their_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    document = Document(organization_id=org_id, user_id=user_id, file_name="uploaded.pdf")
    db.add(document)
    await db.flush()
    extraction = Extraction(
        document_id=document.id, organization_id=org_id, user_id=user_id, document_type="invoice",
    )
    db.add(extraction)
    await db.flush()
    row = await _book(db, org_id, user_id, extraction_id=extraction.id)

    with patch(f"{_PERSISTENCE}.resolve_property_id", AsyncMock(return_value=uuid.uuid4())):
        await read_email(db, org_id, user_id, _receipt("Example Water"), _receipt("Example Gas"))

    proofs = await _proofs(db, org_id)
    assert sorted((p.vendor, p.duplicate_of_transaction_id) for p in proofs) == [
        ("Example Gas", row.id), ("Example Water", row.id),
    ]


@pytest.mark.asyncio
async def test_two_vendors_dropped_for_a_third_vendors_emailed_row_each_keep_their_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    await read_email(db, org_id, user_id, utility_bill())
    with patch(f"{_PERSISTENCE}.resolve_property_id", AsyncMock(return_value=uuid.uuid4())):
        await read_email(db, org_id, user_id, _receipt("Example Water"), _receipt("Example Gas"))

    assert len(await _transactions(db, org_id)) == 1
    assert sorted(p.vendor for p in await _proofs(db, org_id)) == ["Example Gas", "Example Power", "Example Water"]


@pytest.mark.asyncio
async def test_a_respelled_vendor_is_the_same_vendor(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    await _book(db, org_id, user_id)

    await read_email(db, org_id, user_id, utility_bill(), message_id="first")
    await read_email(db, org_id, user_id, utility_bill(vendor="EXAMPLE  POWER, LLC"), message_id="second")

    assert [p.email_message_id for p in await _proofs(db, org_id)] == ["first"]


@pytest.mark.asyncio
async def test_duplicate_of_a_proven_payment_adds_no_second_proof(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, zelle_payment(), message_id="bank-alert")
    outcome = await read_email(db, org_id, user_id, zelle_payment(), message_id="zelle-email")

    assert outcome.records_added == 0
    assert [p.email_message_id for p in await _proofs(db, org_id)] == ["bank-alert"]


@pytest.mark.asyncio
async def test_duplicate_dated_differently_keeps_its_own_proof(db: AsyncSession) -> None:
    """Dedup calls same payer and amount two days apart one payment; it may be two."""
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, zelle_payment(), message_id="first")
    await read_email(db, org_id, user_id, zelle_payment(date="2031-04-11"), message_id="second")

    assert len(await _transactions(db, org_id)) == 1
    assert [p.email_message_id for p in await _proofs(db, org_id)] == ["first", "second"]


async def _seed_payee_rule(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> ClassificationRule:
    rule = ClassificationRule(
        organization_id=org_id, created_by=user_id, match_type="vendor", match_pattern="Example Handyman",
        category="contract_work",
    )
    db.add(rule)
    await db.commit()
    return rule


def _handyman(**overrides: object) -> dict:
    return {
        "vendor": "Example Handyman", "amount": "44.44", "date": "2031-05-07", "document_type": "invoice",
        "tags": ["uncategorized"], "confidence": "high", **overrides,
    }


@pytest.mark.asyncio
async def test_a_duplicate_is_suggested_by_the_payee_rule_without_counting_it_as_applied(
    db: AsyncSession,
) -> None:
    org_id, user_id = await seed_org_user(db)
    rule = await _seed_payee_rule(db, org_id, user_id)
    db.add(Transaction(
        organization_id=org_id, user_id=user_id, transaction_date=date(2031, 5, 7), tax_year=2031,
        vendor="Example Handyman", amount=Decimal("44.44"), transaction_type="expense",
        category="contract_work", status="approved",
    ))
    await db.commit()

    await read_email(db, org_id, user_id, _handyman())

    [proof] = await _proofs(db, org_id)
    await db.refresh(rule)
    assert (proof.category, rule.times_applied) == ("contract_work", 0)


_EMAILS: list[tuple[list[dict], str | None]] = [
    ([utility_bill()], "bills@example.com"),
    ([zelle_payment()], None),
    ([zelle_payment()], None),
    ([_handyman(), _handyman(amount="55.55", date="2031-06-08")], "someone@example.net"),
    ([_handyman(amount=None)], None),
]


async def _book_all(db: AsyncSession) -> dict[str, list]:
    org_id, user_id = await seed_org_user(db)
    rule = await _seed_payee_rule(db, org_id, user_id)
    outcomes = [
        await read_email(db, org_id, user_id, *items, message_id=f"m{index}", sender=sender)
        for index, (items, sender) in enumerate(_EMAILS)
    ]
    volatile = {"id", "organization_id", "user_id", "extraction_id", "created_at", "updated_at"}
    transactions = [
        {c.name: getattr(t, c.name) for c in Transaction.__table__.columns if c.name not in volatile}
        for t in await _transactions(db, org_id)
    ]
    documents = (await db.execute(select(Document).where(Document.organization_id == org_id))).scalars().all()
    links = (await db.execute(
        select(TransactionDocument.link_type)
        .join(Document, Document.id == TransactionDocument.document_id)
        .where(Document.organization_id == org_id)
    )).scalars().all()
    await db.refresh(rule)
    return {
        "outcomes": [(o.records_added, o.skip_reason) for o in outcomes],
        "transactions": sorted(transactions, key=repr),
        "documents": sorted((d.email_message_id, d.document_type, d.status) for d in documents),
        "links": sorted(links),
        "rule_uses": [rule.times_applied],
        "proofs": [len(await _proofs(db, org_id))],
    }


@pytest.mark.asyncio
async def test_booking_is_identical_with_and_without_capture(db: AsyncSession) -> None:
    with patch(f"{_PERSISTENCE}.record_email_payment_proofs", AsyncMock()):
        without = await _book_all(db)
    captured = await _book_all(db)

    assert without.pop("proofs") == [0]
    assert captured.pop("proofs") == [4]
    assert captured == without
    assert captured["rule_uses"] == [2]
    assert len(captured["transactions"]) == 4


@pytest.mark.asyncio
async def test_a_proof_that_cannot_be_written_is_logged_and_booking_stands(
    db: AsyncSession, caplog: pytest.LogCaptureFixture,
) -> None:
    org_id, user_id = await seed_org_user(db)
    real_create = email_payment_proof_repo.create

    async def _fail_the_first(session: AsyncSession, proof: EmailPaymentProof) -> EmailPaymentProof:
        if proof.vendor == "Example Power":
            proof.direction = "sideways"  # refused by the database, inside the savepoint
        return await real_create(session, proof)

    with patch.object(email_payment_proof_repo, "create", _fail_the_first), caplog.at_level(logging.ERROR):
        outcome = await read_email(
            db, org_id, user_id, utility_bill(), utility_bill(vendor="Example Water", amount="33.33"),
            message_id="m-fail",
        )

    assert outcome.records_added == 2
    assert len(await _transactions(db, org_id)) == 2
    assert [p.vendor for p in await _proofs(db, org_id)] == ["Example Water"]
    [record] = [r for r in caplog.records if r.levelno == logging.ERROR]
    assert "m-fail" in record.getMessage() and record.exc_info is not None


@pytest.mark.asyncio
@pytest.mark.usefixtures("audit_listeners")
async def test_payer_handle_is_masked_in_the_audit_log(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)

    await read_email(db, org_id, user_id, zelle_payment())

    result = await db.execute(select(AuditLog.new_value).where(
        AuditLog.table_name == "email_payment_proofs", AuditLog.field_name == "payer_handle",
    ))
    assert result.scalars().all() == ["***"]


@pytest.mark.asyncio
async def test_account_export_includes_only_the_users_own_proofs(db: AsyncSession) -> None:
    org_id, user_id = await seed_org_user(db)
    teammate = User(
        id=uuid.uuid4(), email="teammate@example.com", hashed_password="hash",
        is_active=True, is_superuser=False, is_verified=True,
    )
    db.add(teammate)
    await db.commit()
    await read_email(db, org_id, user_id, zelle_payment())
    await read_email(db, org_id, teammate.id, utility_bill())
    me = await db.get(User, user_id)
    ctx = RequestContext(organization_id=org_id, user_id=user_id, org_role=OrgRole.OWNER)
    app.dependency_overrides[current_active_user] = lambda: me
    app.dependency_overrides[current_org_member] = lambda: ctx
    app.dependency_overrides[get_db] = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    [exported] = response.json()["email_payment_proofs"]
    assert (exported["payer_name"], exported["payer_handle"]) == ("Alex Example", "alex@example.com")
    assert Decimal(exported["amount"]) == Decimal("222.22")

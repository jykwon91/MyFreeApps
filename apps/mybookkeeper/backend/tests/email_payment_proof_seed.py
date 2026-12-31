"""Emails of each kind, and the org they are read into, for the payment proof tests."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.email.email_types import Attachment
from app.models.extraction.email_extraction_outcome import EmailExtractionOutcome
from app.models.extraction.extraction_types import ExtractionData, ExtractionResult
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.services.extraction.extraction_persistence import save_email_extraction


async def seed_org_user(db: AsyncSession) -> tuple[uuid.UUID, uuid.UUID]:
    user = User(
        id=uuid.uuid4(), email=f"proof-{uuid.uuid4().hex[:8]}@example.com", hashed_password="hash",
        is_active=True, is_superuser=False, is_verified=True,
    )
    db.add(user)
    await db.flush()
    org = Organization(id=uuid.uuid4(), name="Proof Org", created_by=user.id)
    db.add(org)
    await db.commit()
    return org.id, user.id


def utility_bill(**overrides: object) -> ExtractionData:
    return {
        "vendor": "Example Power", "amount": "111.11", "date": "2031-03-14", "document_type": "invoice",
        "tags": ["utilities"], "sub_category": "electricity", "confidence": "high",
        "description": "Electricity bill", "usage_quantity": "500.000", "usage_unit": "kwh",
        "service_period_start": "2031-02-05", "service_period_end": "2031-03-04",
        **overrides,
    }


def zelle_payment(**overrides: object) -> ExtractionData:
    return {
        "vendor": "Zelle", "amount": "222.22", "date": "2031-04-09", "document_type": "invoice",
        "tags": ["rental_revenue"], "confidence": "high", "payer_name": "Alex Example",
        "payer_handle": "alex@example.com", "description": "Zelle from Alex Example",
        **overrides,
    }


async def read_email(
    db: AsyncSession,
    org_id: uuid.UUID,
    user_id: uuid.UUID,
    *items: ExtractionData,
    message_id: str | None = None,
    sender: str | None = None,
    attachment: Attachment | None = None,
) -> EmailExtractionOutcome:
    result: ExtractionResult = {"data": list(items), "tokens": 10}
    outcome = await save_email_extraction(
        message_id=message_id or f"msg-{uuid.uuid4().hex}",
        subject="A notification",
        result=result,
        source_att=attachment,
        organization_id=org_id,
        user_id=user_id,
        db=db,
        sender_email=sender,
    )
    await db.commit()
    return outcome

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint, Date, DateTime, ForeignKey, Index, Numeric, String, UniqueConstraint, func, text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.email_payment_proof_constants import (
    PROOF_DIRECTIONS_SQL,
    PROOF_KINDS_SQL,
    PROOF_TEXT_MAX_LENGTH,
)
from app.core.utility_usage_constants import USAGE_UNITS_SQL
from app.db.base import Base


class EmailPaymentProof(Base):
    """What one item read from an email says was billed or paid.

    It is evidence, not a booking. Whether it is matched to a bank row is not
    stored: it follows from the ``transaction_documents`` links of its document.
    ``document_id`` is NULL when the item duplicated a row already booked, so no
    document was saved for it; ``email_message_id`` still names the email, and
    ``duplicate_of_transaction_id`` the row it was judged a duplicate of. That
    is a record of the reading: if dedup or a merge later replaces the row, it
    still names the replaced (soft-deleted) one.
    """

    __tablename__ = "email_payment_proofs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()"),
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    document_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), nullable=True,
    )
    extraction_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("extractions.id", ondelete="SET NULL"), nullable=True,
    )
    duplicate_of_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True,
    )
    email_message_id: Mapped[str] = mapped_column(String(PROOF_TEXT_MAX_LENGTH))

    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    transaction_date: Mapped[date] = mapped_column(Date)
    direction: Mapped[str] = mapped_column(String(10))
    proof_kind: Mapped[str] = mapped_column(String(10))
    vendor: Mapped[str | None] = mapped_column(String(PROOF_TEXT_MAX_LENGTH), nullable=True)
    payer_name: Mapped[str | None] = mapped_column(String(PROOF_TEXT_MAX_LENGTH), nullable=True)
    payer_handle: Mapped[str | None] = mapped_column(String(PROOF_TEXT_MAX_LENGTH), nullable=True)
    sender_domain: Mapped[str | None] = mapped_column(String(PROOF_TEXT_MAX_LENGTH), nullable=True)

    # Suggestions read from the email; nothing is filed by them.
    category: Mapped[str] = mapped_column(String(50))
    property_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("properties.id", ondelete="SET NULL"), nullable=True,
    )
    usage_quantity: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    usage_unit: Mapped[str | None] = mapped_column(String(10), nullable=True)
    service_period_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    service_period_end: Mapped[date | None] = mapped_column(Date, nullable=True)

    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        UniqueConstraint("document_id", name="uq_email_payment_proofs_document_id"),
        CheckConstraint("amount > 0", name="chk_email_payment_proofs_amount_positive"),
        CheckConstraint(f"direction IN {PROOF_DIRECTIONS_SQL}", name="chk_email_payment_proofs_direction"),
        CheckConstraint(f"proof_kind IN {PROOF_KINDS_SQL}", name="chk_email_payment_proofs_kind"),
        CheckConstraint(
            f"usage_unit IS NULL OR usage_unit IN {USAGE_UNITS_SQL}", name="chk_email_payment_proofs_usage_unit",
        ),
        CheckConstraint(
            "(usage_quantity IS NULL) = (usage_unit IS NULL)", name="chk_email_payment_proofs_usage_paired",
        ),
        CheckConstraint(
            "usage_quantity IS NULL OR usage_quantity >= 0", name="chk_email_payment_proofs_usage_non_negative",
        ),
        CheckConstraint(
            "(service_period_start IS NULL) = (service_period_end IS NULL)",
            name="chk_email_payment_proofs_service_period_paired",
        ),
        CheckConstraint(
            "service_period_start IS NULL OR service_period_end >= service_period_start",
            name="chk_email_payment_proofs_service_period_order",
        ),
        Index("ix_email_payment_proofs_org_date", "organization_id", "transaction_date"),
        Index("ix_email_payment_proofs_user_id", "user_id"),
        Index("ix_email_payment_proofs_extraction_id", "extraction_id"),
        Index("ix_email_payment_proofs_property_id", "property_id"),
        Index("ix_email_payment_proofs_duplicate_of_transaction_id", "duplicate_of_transaction_id"),
    )

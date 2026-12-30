import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index,
    Numeric, SmallInteger, String, Text, text,
)
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID, JSONB

from app.core.spending_category_enums import TRANSACTION_SCOPES_SQL
from app.core.utility_usage_constants import USAGE_UNITS
from app.db.base import Base

_USAGE_UNIT_IN = ", ".join(f"'{unit}'" for unit in sorted(USAGE_UNITS))


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    property_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("properties.id", ondelete="SET NULL"), nullable=True)
    activity_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("activities.id", ondelete="SET NULL"), nullable=True)
    extraction_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("extractions.id", ondelete="SET NULL"), nullable=True)
    # Host-curated link to a row in the Vendors rolodex (PR 4.2 / RENTALS_PLAN.md §5.4).
    # ON DELETE SET NULL — hard-deleting a vendor preserves transaction history.
    # The free-text ``vendor`` column above stays as the AI-extracted name; this
    # FK is the host's manual mapping. No backref on Vendor — keeps the model
    # one-directional to avoid accidental N+1 traps.
    vendor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("vendors.id", ondelete="SET NULL", name="fk_txn_vendor"),
        nullable=True,
    )
    # The account the money moved through (Financial Accounts). On a transfer
    # it is the account the money LEFT; ``transfer_to_account_id`` is where it
    # arrived. One row per transfer, not one per leg, so nothing that counts
    # rows can count a transfer twice. SET NULL: deleting an account keeps the
    # history, it just stops saying which account it was.
    account_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("financial_accounts.id", ondelete="SET NULL", name="fk_txn_account"),
        nullable=True,
    )
    transfer_to_account_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("financial_accounts.id", ondelete="SET NULL", name="fk_txn_transfer_to_account"),
        nullable=True,
    )
    # Tenant who made this payment — set by the attribution pipeline or manually
    # by the host. ON DELETE SET NULL — deleting an applicant preserves history.
    applicant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("applicants.id", ondelete="SET NULL", name="fk_txn_applicant"),
        nullable=True,
    )
    # How the applicant link was established — NULL for unattributed transactions.
    attribution_source: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # AI-extracted sender name — used by the attribution matcher.
    payer_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Whether this transaction is for the rental, the business, or personal
    # spending.  Personal transactions are excluded from every tax figure and
    # from analytics; rental and business remain on their respective schedules.
    # Existing rows default to 'rental' — no data is rewritten.
    transaction_scope: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default="rental",
    )
    # The personal spending category chosen by the user (e.g. "Groceries",
    # "Dining").  NULL for rental / business transactions.  SET NULL if the
    # category is deleted.
    spending_category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("spending_categories.id", ondelete="SET NULL", name="fk_txn_spending_category"),
        nullable=True,
    )
    # AI-extracted stable sender handle (Zelle email/phone, Venmo @user, Cash
    # App $tag) when the payment notification exposed one — NULL otherwise
    # (most Zelle bank alerts show only a name). Informational on the txn; read
    # by confirm/manual-link to seed the learned alias's handle so two
    # different people who share a name resolve to different tenants.
    payer_handle: Mapped[str | None] = mapped_column(String(255), nullable=True)

    transaction_date: Mapped[date] = mapped_column(Date)
    tax_year: Mapped[int] = mapped_column(SmallInteger)
    vendor: Mapped[str | None] = mapped_column(String(255), nullable=True)
    normalized_vendor: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    transaction_type: Mapped[str] = mapped_column(String(10))

    category: Mapped[str] = mapped_column(String(50))
    sub_category: Mapped[str | None] = mapped_column(String(50), nullable=True)

    # Metered consumption for utility bills. NULL on every non-utility row, and
    # also on utility notifications that state only an amount due — a bill's
    # dollar amount cannot be compared across months, or against a contracted
    # c/kWh rate, without the quantity it was charged on.
    usage_quantity: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    usage_unit: Mapped[str | None] = mapped_column(String(10), nullable=True)
    # The period the usage covers. Distinct from transaction_date: utility
    # periods routinely straddle two calendar months, so billing-month
    # aggregation on transaction_date alone misattributes consumption.
    service_period_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    service_period_end: Mapped[date | None] = mapped_column(Date, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    tax_relevant: Mapped[bool] = mapped_column(Boolean, default=False)
    schedule_e_line: Mapped[str | None] = mapped_column(String(50), nullable=True)

    is_capital_improvement: Mapped[bool] = mapped_column(Boolean, default=False)
    placed_in_service_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    channel: Mapped[str | None] = mapped_column(String(100), nullable=True)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    payment_method: Mapped[str | None] = mapped_column(String(50), nullable=True)

    status: Mapped[str] = mapped_column(String(20), default="pending")
    # What ``status`` was when the row was marked a personal transfer, so
    # un-marking puts it back exactly (an auto-approved Zelle goes back to
    # counting, an unverified one back to review). Set whenever status is
    # ``personal_transfer``; cleared on un-marking.
    status_before_personal_transfer: Mapped[str | None] = mapped_column(String(20), nullable=True)
    review_fields: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    review_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    reconciled: Mapped[bool] = mapped_column(Boolean, default=False)
    reconciled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    is_manual: Mapped[bool] = mapped_column(Boolean, default=False)

    external_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    external_source: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # The source's own category for the row, as the source named it (for
    # Plaid, the personal_finance_category ``primary``). Kept apart from
    # ``category`` so re-mapping or pairing transfer legs never depends on what
    # the person later filed the row under.
    external_category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_pending: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    duplicate_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # When a person last chose this row's category, scope or property (an edit
    # or a split). A payee rule never refiles a row that has one.
    filed_by_person_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        CheckConstraint("amount > 0", name="chk_txn_amount_positive"),
        CheckConstraint(
            "transaction_type IN ('income', 'expense', 'transfer')",
            name="chk_txn_type",
        ),
        CheckConstraint(
            "status IN ('pending', 'approved', 'needs_review', 'duplicate', 'unverified', "
            "'personal_transfer')",
            name="chk_txn_status",
        ),
        # One-directional: a deleted personal transfer becomes 'duplicate' like
        # every deleted row, and keeps the record of what it was before.
        CheckConstraint(
            "status <> 'personal_transfer' OR status_before_personal_transfer IS NOT NULL",
            name="chk_txn_personal_transfer_prior_set",
        ),
        CheckConstraint(
            "status_before_personal_transfer IS NULL OR status_before_personal_transfer IN "
            "('pending', 'needs_review', 'unverified', 'approved')",
            name="chk_txn_personal_transfer_prior",
        ),
        CheckConstraint(
            "category IN ("
            "'rental_revenue', 'cleaning_fee_revenue', 'business_income', "
            "'maintenance', 'contract_work', 'cleaning_expense', 'utilities', "
            "'management_fee', 'insurance', 'mortgage_interest', 'mortgage_principal', "
            "'taxes', 'channel_fee', 'advertising', 'legal_professional', 'travel', "
            "'furnishings', 'other_expense', 'uncategorized', 'security_deposit', "
            "'supplies', 'home_office', 'meals', 'vehicle_expenses', "
            "'health_insurance', 'education_training', 'transfer'"
            ")",
            name="chk_txn_category",
        ),
        CheckConstraint(
            "channel IS NULL OR channel IN ('airbnb', 'vrbo', 'booking.com', 'direct')",
            name="chk_txn_channel",
        ),
        CheckConstraint(
            "payment_method IS NULL OR payment_method IN ("
            "'check', 'credit_card', 'bank_transfer', 'cash', 'platform_payout', 'other'"
            ")",
            name="chk_txn_payment",
        ),
        CheckConstraint(
            "schedule_e_line IS NULL OR schedule_e_line IN ("
            "'line_3_rents_received', 'line_4_royalties', "
            "'line_5_advertising', 'line_6_auto_travel', 'line_7_cleaning_maintenance', "
            "'line_8_commissions', 'line_9_insurance', 'line_10_legal_professional', "
            "'line_12_mortgage_interest', 'line_13_other_interest', 'line_14_repairs', "
            "'line_16_taxes', 'line_17_utilities', 'line_18_depreciation', 'line_19_other'"
            ")",
            name="chk_txn_schedule_e",
        ),
        CheckConstraint(
            f"usage_unit IS NULL OR usage_unit IN ({_USAGE_UNIT_IN})",
            name="chk_txn_usage_unit",
        ),
        # A quantity with no unit cannot be compared to anything, and a unit
        # with no quantity carries no information — reject either half alone.
        CheckConstraint(
            "(usage_quantity IS NULL) = (usage_unit IS NULL)",
            name="chk_txn_usage_paired",
        ),
        # >= 0, not > 0: a vacant month legitimately bills 0 kWh against the
        # base charge, and rejecting it would drop valid data.
        CheckConstraint(
            "usage_quantity IS NULL OR usage_quantity >= 0",
            name="chk_txn_usage_non_negative",
        ),
        # Half a period cannot bucket anything, so the boundaries pair the same
        # way the quantity and its unit do.
        CheckConstraint(
            "(service_period_start IS NULL) = (service_period_end IS NULL)",
            name="chk_txn_service_period_paired",
        ),
        CheckConstraint(
            "service_period_start IS NULL OR service_period_end >= service_period_start",
            name="chk_txn_service_period_order",
        ),
        CheckConstraint(
            "tax_year >= 2020 AND tax_year <= 2099",
            name="chk_txn_tax_year",
        ),
        CheckConstraint(
            "NOT is_capital_improvement OR placed_in_service_date IS NOT NULL",
            name="chk_txn_capital",
        ),
        CheckConstraint(
            "(transaction_type = 'income' AND category IN ("
            "'rental_revenue', 'cleaning_fee_revenue', 'business_income', "
            "'uncategorized', 'security_deposit'"
            ")) OR "
            "(transaction_type = 'expense' AND category NOT IN ("
            "'rental_revenue', 'cleaning_fee_revenue', 'business_income', 'security_deposit', "
            "'transfer'"
            ")) OR "
            "(transaction_type = 'transfer' AND category = 'transfer')",
            name="chk_txn_type_category",
        ),
        # Only a transfer has a destination account.
        CheckConstraint(
            "transfer_to_account_id IS NULL OR transaction_type = 'transfer'",
            name="chk_txn_transfer_to_only_transfer",
        ),
        CheckConstraint(
            "account_id IS NULL OR transfer_to_account_id IS NULL"
            " OR account_id <> transfer_to_account_id",
            name="chk_txn_transfer_distinct_accounts",
        ),
        # Moving your own money is not a tax event, so a transfer can never
        # reach a tax form or a depreciation schedule.
        CheckConstraint(
            "transaction_type <> 'transfer' OR ("
            "NOT tax_relevant AND schedule_e_line IS NULL AND NOT is_capital_improvement"
            ")",
            name="chk_txn_transfer_not_tax",
        ),
        Index("ix_txn_normalized_vendor", "normalized_vendor"),
        Index(
            "ix_txn_org_date", "organization_id", "transaction_date",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "ix_txn_org_property_date", "organization_id", "property_id", "transaction_date",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "ix_txn_org_type_date", "organization_id", "transaction_type", "transaction_date",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "ix_txn_org_category_date", "organization_id", "category", "transaction_date",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "ix_txn_org_status", "organization_id", "status",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "ix_txn_org_activity_date", "organization_id", "activity_id", "transaction_date",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index("ix_txn_extraction", "extraction_id"),
        Index(
            "ix_txn_org_tax_year", "organization_id", "tax_year",
            postgresql_where=text("deleted_at IS NULL AND status = 'approved'"),
        ),
        Index(
            "ix_txn_org_reconciled", "organization_id", "reconciled",
            postgresql_where=text("deleted_at IS NULL AND reconciled = false"),
        ),
        Index(
            "ix_txn_summary", "organization_id", "transaction_date", "transaction_type", "category",
            postgresql_where=text("deleted_at IS NULL AND status = 'approved'"),
        ),
        Index(
            "uq_txn_external", "organization_id", "external_source", "external_id",
            unique=True,
            postgresql_where=text("external_id IS NOT NULL"),
        ),
        Index(
            "ix_txn_dedup_lookup", "organization_id", "amount", "transaction_type",
            postgresql_where=text("deleted_at IS NULL AND status != 'duplicate'"),
        ),
        CheckConstraint(
            "sub_category IS NULL OR sub_category IN ("
            "'electricity', 'water', 'gas', 'internet', 'trash', 'sewer'"
            ")",
            name="chk_txn_sub_category",
        ),
        # Partial index on the vendor FK — most transactions have no vendor
        # link, so indexing only the populated rows keeps the index lean.
        # Ships in migration ``h0j2k5m7n9p1`` (PR 4.2).
        Index(
            "ix_txn_vendor_id_partial", "vendor_id",
            postgresql_where=text("vendor_id IS NOT NULL"),
        ),
        # The account filter on Transactions matches either side of a
        # transfer, so both FKs are indexed. Most rows have no account yet.
        Index(
            "ix_txn_account_id_partial", "account_id",
            postgresql_where=text("account_id IS NOT NULL"),
        ),
        Index(
            "ix_txn_transfer_to_account_id_partial", "transfer_to_account_id",
            postgresql_where=text("transfer_to_account_id IS NOT NULL"),
        ),
        # Partial index on the applicant FK — only attributed transactions.
        Index(
            "ix_txn_applicant_id_partial", "applicant_id",
            postgresql_where=text("applicant_id IS NOT NULL"),
        ),
        CheckConstraint(
            "attribution_source IS NULL OR attribution_source IN "
            "('auto_exact', 'auto_fuzzy_confirmed', 'auto_alias', 'manual')",
            name="chk_txn_attribution_source",
        ),
        CheckConstraint(
            f"transaction_scope IN {TRANSACTION_SCOPES_SQL}",
            name="chk_txn_scope",
        ),
        # Personal spending is tracked, never taxed: it can never reach a tax
        # form or a depreciation schedule (see services/transactions/scope_rules).
        CheckConstraint(
            "transaction_scope <> 'personal' OR ("
            "NOT tax_relevant AND schedule_e_line IS NULL AND NOT is_capital_improvement"
            ")",
            name="chk_txn_personal_not_tax",
        ),
        # Nor is it rental finance: a personal row is never filed under a property.
        CheckConstraint(
            "transaction_scope <> 'personal' OR property_id IS NULL",
            name="chk_txn_personal_no_property",
        ),
        CheckConstraint(
            "spending_category_id IS NULL OR transaction_scope = 'personal'",
            name="chk_txn_spending_category_personal",
        ),
        # Personal spending category: only meaningful on personal-scope rows.
        # NULL on rental / business rows.
        Index(
            "ix_txn_spending_category_id_partial", "spending_category_id",
            postgresql_where=text("spending_category_id IS NOT NULL"),
        ),
    )

    organization = relationship("Organization")
    user = relationship("User")
    linked_property = relationship("Property")
    activity = relationship("Activity")
    extraction = relationship("Extraction")
    # Forward-only relationship to the Vendors rolodex entry. Deliberately no
    # backref on Vendor — see vendor_id column docstring.
    vendor_rolodex_entry = relationship("Vendor", lazy="noload")
    linked_documents = relationship("TransactionDocument", back_populates="transaction", lazy="noload")
    spending_category = relationship("SpendingCategory", lazy="noload")
    # Loaded with every transaction (one extra IN query per batch): a split
    # row read without its shares would look like a row with no property.
    # Largest share first, which is where an even split's odd cent sits.
    property_splits = relationship(
        "TransactionPropertySplit",
        back_populates="transaction",
        lazy="selectin",
        cascade="all, delete-orphan",
        order_by="(TransactionPropertySplit.amount.desc(), TransactionPropertySplit.id)",
    )

    @hybrid_property
    def source_document_id(self) -> object:
        if self.extraction:
            return self.extraction.document_id
        try:
            if self.linked_documents:
                return self.linked_documents[0].document_id
        except Exception:
            pass
        return None

    @hybrid_property
    def source_file_name(self) -> str | None:
        if self.extraction and self.extraction.document:
            return self.extraction.document.file_name
        try:
            if self.linked_documents and self.linked_documents[0].document:
                return self.linked_documents[0].document.file_name
        except Exception:
            pass
        return None


from sqlalchemy import event as _sa_event
from app.core.vendors import normalize_vendor as _normalize


@_sa_event.listens_for(Transaction, "init")
@_sa_event.listens_for(Transaction, "load")
def _set_normalized_vendor(target: Transaction, *_args, **_kwargs) -> None:
    if target.vendor is not None and not target.normalized_vendor:
        target.normalized_vendor = _normalize(target.vendor)


@_sa_event.listens_for(Transaction, "init")
def _start_with_no_shares(target: Transaction, _args, kwargs) -> None:
    # A new row has no shares. Set that now: after a flush, an untouched
    # collection would be loaded on first read, which an async session can't
    # do implicitly (MissingGreenlet when the row is serialized).
    if "property_splits" not in kwargs:
        target.property_splits = []


@_sa_event.listens_for(Transaction.vendor, "set")
def _vendor_changed(_target: Transaction, value: str | None, _oldvalue, _initiator) -> None:
    _target.normalized_vendor = _normalize(value) if value else None

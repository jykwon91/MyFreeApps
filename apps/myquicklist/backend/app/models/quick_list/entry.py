"""One captured note. It always belongs to a list: Unsorted until the categorizer places it.

``client_id`` is the id the device made when the note was jotted, unique per user, so
an offline phone that sends the same capture twice gets one row. ``captured_at`` is the
device's clock at capture (lists sort by it); ``created_at`` is when the server saved it.

The categorizer claims an entry by stamping ``category_attempted_at`` (and counting
``category_attempts``); its result is written only if the entry is unchanged since the
claim (same ``updated_at``), so an owner's edit or move made mid-call is never overwritten. ``category_error`` is why it failed.
When it failed for low confidence, ``suggested_list_id`` is the list it leaned towards, so
the owner can confirm it with one tap; any later sort, move or re-sort clears it.

``(list_id, user_id)`` and ``(suggested_list_id, user_id)`` reference
``quick_list(id, user_id)`` with no ON DELETE action: a list with entries can't be dropped
out from under them, and an entry can't point at another user's list. Deleting the user
removes both.
"""
import uuid
from datetime import datetime, timezone

from platform_shared.core.sql_check import in_values_sql, length_between_sql
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
# Aliased: the class body's ``text`` column would shadow ``sqlalchemy.text``.
from sqlalchemy import text as sql_text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.auto_retry_sql import auto_retryable_where_sql
from app.core.category_status import CategoryStatus
from app.core.consume_tag import ConsumeTag
from app.core.quick_list_constants import ENTRY_TEXT_MAX_LENGTH
from app.db.base import Base


class Entry(Base):
    __tablename__ = "entry"
    __table_args__ = (
        CheckConstraint(in_values_sql("category_status", CategoryStatus), name="ck_entry_category_status"),
        CheckConstraint(in_values_sql("consume_tag", ConsumeTag, nullable=True), name="ck_entry_consume_tag"),
        CheckConstraint(
            "confidence IS NULL OR (confidence >= 0 AND confidence <= 1)", name="ck_entry_confidence",
        ),
        CheckConstraint(length_between_sql("text", ENTRY_TEXT_MAX_LENGTH), name="ck_entry_text_length"),
        UniqueConstraint("user_id", "client_id", name="uq_entry_user_client_id"),
        # The list must be one of the entry's own user's. No ON DELETE action: a list
        # with entries can't be deleted out from under them.
        ForeignKeyConstraint(
            ["list_id", "user_id"], ["quick_list.id", "quick_list.user_id"], name="fk_entry_list_user",
        ),
        # Null unless the categorizer was unsure; checked only when set (MATCH SIMPLE).
        ForeignKeyConstraint(
            ["suggested_list_id", "user_id"],
            ["quick_list.id", "quick_list.user_id"],
            name="fk_entry_suggested_list_user",
        ),
        # The newest-first list, for one user and for one list.
        Index("ix_entry_user_captured", "user_id", "captured_at", "id"),
        Index("ix_entry_list_captured", "list_id", "captured_at", "id"),
        # Backs fk_entry_suggested_list_user, so a list's row lock or delete check doesn't scan entries.
        Index(
            "ix_entry_suggested_list_user",
            "suggested_list_id",
            "user_id",
            postgresql_where=sql_text("suggested_list_id IS NOT NULL"),
        ),
        # Only the entries the retry sweep may pick (see app.core.auto_retry_sql).
        Index(
            "ix_entry_user_auto_retryable",
            "user_id",
            "captured_at",
            postgresql_where=sql_text(auto_retryable_where_sql()),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("user.id", ondelete="CASCADE"),
        nullable=False,
    )
    list_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    category_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default=CategoryStatus.PENDING, server_default=CategoryStatus.PENDING.value,
    )
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    category_error: Mapped[str | None] = mapped_column(String(64), nullable=True)
    suggested_list_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    category_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    category_attempted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=sql_text("false"))
    consume_tag: Mapped[str | None] = mapped_column(String(16), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )

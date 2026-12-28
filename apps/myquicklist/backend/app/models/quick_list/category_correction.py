"""The owner put an entry on a list themselves: a few-shot example for the categorizer.

``entry_text`` is the note's text at the move. An entry holds one correction, its latest
move (``updated_at`` is when it happened); deleting the entry deletes it, so a deleted
note's text doesn't live on in prompts or exports.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.quick_list_constants import ENTRY_TEXT_MAX_LENGTH
from app.core.sql_check import length_between_sql
from app.db.base import Base


class CategoryCorrection(Base):
    __tablename__ = "category_correction"
    __table_args__ = (
        CheckConstraint(
            length_between_sql("entry_text", ENTRY_TEXT_MAX_LENGTH), name="ck_category_correction_text_length",
        ),
        UniqueConstraint("entry_id", name="uq_category_correction_entry_id"),
        ForeignKeyConstraint(
            ["list_id", "user_id"],
            ["quick_list.id", "quick_list.user_id"],
            name="fk_category_correction_list_user",
            ondelete="CASCADE",
        ),
        # The newest moves first, for the few-shot examples.
        Index("ix_category_correction_user_updated", "user_id", "updated_at"),
        Index("ix_category_correction_list_id", "list_id"),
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
    entry_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("entry.id", ondelete="CASCADE"),
        nullable=False,
    )
    list_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    entry_text: Mapped[str] = mapped_column(Text, nullable=False)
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

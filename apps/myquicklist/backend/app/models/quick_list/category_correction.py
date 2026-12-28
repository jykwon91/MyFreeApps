"""The owner put an entry on a list themselves: a few-shot example for the categorizer.

It holds no copy of the note: prompts and exports read the entry's current text
through ``entry_id``, so an edit or delete never leaves an old version behind. An
entry holds one correction, its latest move (``updated_at`` is when it happened).
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CategoryCorrection(Base):
    __tablename__ = "category_correction"
    __table_args__ = (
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

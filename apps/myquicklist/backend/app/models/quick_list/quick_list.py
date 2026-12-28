"""A list entries are sorted into (car-camping ideas, groceries, ...).

Named ``QuickList`` / ``quick_list`` rather than ``List`` so it never reads as the
builtin or ``typing.List``. ``is_system`` marks the one built-in Unsorted list each
user has (a partial unique index holds it to one); it can't be renamed or re-kinded.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.list_kind import ListKind
from app.core.quick_list_constants import LIST_NAME_MAX_LENGTH
from app.core.sql_check import in_values_sql
from app.db.base import Base


class QuickList(Base):
    __tablename__ = "quick_list"
    __table_args__ = (
        CheckConstraint(in_values_sql("kind", ListKind), name="ck_quick_list_kind"),
        Index("ix_quick_list_user_id", "user_id"),
        # Names are unique per user whatever their case: the categorizer prompt names lists.
        Index("uq_quick_list_user_name", "user_id", func.lower(text("name")), unique=True),
        Index(
            "uq_quick_list_user_system",
            "user_id",
            unique=True,
            postgresql_where=text("is_system"),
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
    name: Mapped[str] = mapped_column(String(LIST_NAME_MAX_LENGTH), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    is_system: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false"),
    )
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

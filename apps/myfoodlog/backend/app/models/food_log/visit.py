"""One meal at a place: when the owner arrived (and left), how it went, and their notes.

A visit stores the confirmed place and the times only. It never carries the device's position. ``client_id``
is the phone's own id for the visit, unique per user, so a retried offline write is one row.
``(place_id, user_id)`` is a composite foreign key to ``place(id, user_id)``, so a visit can't point at another
user's place; deleting a place deletes its visits. ``search`` is a generated tsvector over the notes.
"""
import uuid
from datetime import datetime

from platform_shared.core.sql_check import in_values_sql
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import TSVECTOR, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.food_log_constants import LOCAL_TZ_MAX_LENGTH, VISIT_NOTES_MAX_LENGTH
from app.core.reaction import Reaction
from app.db.base import Base
from app.models.timestamp_mixin import TimestampMixin


class Visit(TimestampMixin, Base):
    __tablename__ = "visit"
    __table_args__ = (
        CheckConstraint(in_values_sql("reaction", Reaction, nullable=True), name="ck_visit_reaction"),
        CheckConstraint("left_at IS NULL OR left_at >= visited_at", name="ck_visit_left_after_arrival"),
        UniqueConstraint("id", "user_id", name="uq_visit_id_user"),
        UniqueConstraint("user_id", "client_id", name="uq_visit_user_client_id"),
        ForeignKeyConstraint(
            ["place_id", "user_id"], ["place.id", "place.user_id"], name="fk_visit_place_user", ondelete="CASCADE",
        ),
        CheckConstraint(f"notes IS NULL OR char_length(notes) <= {VISIT_NOTES_MAX_LENGTH}", name="ck_visit_notes_length"),
        Index("ix_visit_search", "search", postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), nullable=False,
    )
    place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    visited_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # The IANA zone the phone was in, so "dinner" stays dinner when the owner travels.
    local_tz: Mapped[str] = mapped_column(String(LOCAL_TZ_MAX_LENGTH), nullable=False)
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reaction: Mapped[str | None] = mapped_column(String(16), nullable=True)
    would_return: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    nudge_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    nudge_dismissed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    search: Mapped[str] = mapped_column(
        TSVECTOR, Computed("to_tsvector('english', coalesce(notes, ''))", persisted=True), nullable=False,
    )


# The newest-first visit list of one user; written after the class so it can name the columns descending.
Index("ix_visit_user_visited", Visit.user_id, Visit.visited_at.desc(), Visit.id.desc())
# One index for a place's newest-first visit list, the merge's move of its visits and the cascade of a place delete.
Index("ix_visit_place_user", Visit.place_id, Visit.user_id, Visit.visited_at.desc(), Visit.id.desc())

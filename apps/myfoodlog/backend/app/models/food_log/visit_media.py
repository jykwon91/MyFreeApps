"""One photo of a visit (optionally of one of its dishes).

The row is written ``pending`` before anything reaches storage, so a crash between the two leaves a row the
sweep can find; it turns ``ready`` once both stored sizes (``storage_key`` and ``thumb_key``) are written.
The stored bytes are re-encoded by the server: no EXIF, no GPS. ``dish_id`` is set to NULL when its dish is
deleted (the photo stays on the visit). ``(visit_id, user_id)`` is a composite foreign key (ON DELETE CASCADE);
``(dish_id, visit_id, user_id)`` is one to ``dish(id, visit_id, user_id)`` whose SET NULL names only
``dish_id``, so the database itself refuses a dish of another visit or user.
"""
import uuid
from datetime import datetime

from platform_shared.core.sql_check import in_values_sql
from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy import text as sql_text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.food_log_constants import MEDIA_STORAGE_KEY_MAX_LENGTH, MEDIA_STORED_CONTENT_TYPES
from app.core.media_status import MediaStatus
from app.db.base import Base
from app.models.timestamp_mixin import TimestampMixin

_CONTENT_TYPE_SQL = "content_type IN (" + ", ".join(f"'{value}'" for value in MEDIA_STORED_CONTENT_TYPES) + ")"


class VisitMedia(TimestampMixin, Base):
    __tablename__ = "visit_media"
    __table_args__ = (
        CheckConstraint(in_values_sql("status", MediaStatus), name="ck_visit_media_status"),
        CheckConstraint(_CONTENT_TYPE_SQL, name="ck_visit_media_content_type"),
        CheckConstraint("size_bytes >= 0", name="ck_visit_media_size"),
        UniqueConstraint("user_id", "client_id", name="uq_visit_media_user_client_id"),
        UniqueConstraint("storage_key", name="uq_visit_media_storage_key"),
        UniqueConstraint("thumb_key", name="uq_visit_media_thumb_key"),
        ForeignKeyConstraint(
            ["visit_id", "user_id"],
            ["visit.id", "visit.user_id"],
            name="fk_visit_media_visit_user",
            ondelete="CASCADE",
        ),
        # The dish must be one of this visit and user; only ``dish_id`` is cleared when the dish goes
        # (PostgreSQL 15+: a plain SET NULL would also clear visit_id and user_id).
        ForeignKeyConstraint(
            ["dish_id", "visit_id", "user_id"],
            ["dish.id", "dish.visit_id", "dish.user_id"],
            name="fk_visit_media_dish_visit_user",
            ondelete="SET NULL (dish_id)",
        ),
        Index("ix_visit_media_visit_user", "visit_id", "user_id"),
        Index("ix_visit_media_dish", "dish_id", postgresql_where=sql_text("dish_id IS NOT NULL")),
        # The sweep looks for rows that never finished.
        Index("ix_visit_media_pending", "created_at", postgresql_where=sql_text("status = 'pending'")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), nullable=False,
    )
    visit_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    dish_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(MEDIA_STORAGE_KEY_MAX_LENGTH), nullable=False)
    thumb_key: Mapped[str] = mapped_column(String(MEDIA_STORAGE_KEY_MAX_LENGTH), nullable=False)
    content_type: Mapped[str] = mapped_column(String(32), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0, server_default="0")
    taken_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default=MediaStatus.PENDING.value, server_default=MediaStatus.PENDING.value,
    )

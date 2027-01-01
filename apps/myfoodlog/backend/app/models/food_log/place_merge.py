"""A place that was merged into another, kept so a delayed offline write still finds its place.

A phone that was offline when two places were merged may still send a visit for the merged-away place (by its
id) or replay that place's creation (by its ``client_id``). ``from_place_id`` has no foreign key: the place is
gone. Both resolve to ``into_place_id`` here, and so does the merged-away place's OpenStreetMap element
(``from_provider`` / ``from_provider_ref``), so another phone that finds the same restaurant doesn't recreate it. ``(into_place_id, user_id)`` is a composite foreign key to
``place(id, user_id)`` (ON DELETE CASCADE): deleting the surviving place drops the records pointing at it.
"""
import uuid

from platform_shared.core.sql_check import in_values_sql
from sqlalchemy import CheckConstraint, ForeignKey, ForeignKeyConstraint, Index, String, UniqueConstraint, func
from sqlalchemy import text as sql_text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.food_log_constants import PLACE_PROVIDER_REF_MAX_LENGTH
from app.core.place_provider import PlaceProvider
from app.db.base import Base
from app.models.timestamp_mixin import TimestampMixin


class PlaceMerge(TimestampMixin, Base):
    __tablename__ = "place_merge"
    __table_args__ = (
        UniqueConstraint("user_id", "from_place_id", name="uq_place_merge_user_from_place"),
        UniqueConstraint("user_id", "from_client_id", name="uq_place_merge_user_from_client"),
        CheckConstraint(in_values_sql("from_provider", PlaceProvider), name="ck_place_merge_from_provider"),
        CheckConstraint(
            "(from_provider = 'manual') = (from_provider_ref IS NULL)", name="ck_place_merge_from_provider_ref",
        ),
        # The same OpenStreetMap element can't come back under a new ``client_id`` once its place was merged away.
        Index(
            "uq_place_merge_user_from_provider_ref",
            "user_id",
            "from_provider",
            "from_provider_ref",
            unique=True,
            postgresql_where=sql_text("from_provider_ref IS NOT NULL"),
        ),
        ForeignKeyConstraint(
            ["into_place_id", "user_id"],
            ["place.id", "place.user_id"],
            name="fk_place_merge_into_place_user",
            ondelete="CASCADE",
        ),
        Index("ix_place_merge_into_place_user", "into_place_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), nullable=False,
    )
    from_place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    from_client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    from_provider: Mapped[str] = mapped_column(String(16), nullable=False)
    from_provider_ref: Mapped[str | None] = mapped_column(String(PLACE_PROVIDER_REF_MAX_LENGTH), nullable=True)
    into_place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)

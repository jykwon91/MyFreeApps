"""A restaurant or other place the owner ate at.

``provider`` says where its identity comes from: an OpenStreetMap element (``provider_ref`` is its
``node/123`` style id) or typed in by the owner (``manual``, no ref). ``name``, ``address`` and the
coordinates are stored at the time the owner confirmed the place, as OpenStreetMap's data licence allows.
The coordinates are the place's, never the device's.

``client_id`` is the id the phone made when it created the place, unique per user, so an offline phone that
sends the same place twice gets one row. ``(id, user_id)`` is unique so visits can reference a place of their
own user with a composite foreign key. ``search`` is a generated tsvector over the name. The coordinates are
not indexed: nothing queries the stored places by position (nearby asks OpenStreetMap).
"""
import uuid

from platform_shared.core.sql_check import in_values_sql, length_between_sql
from sqlalchemy import Boolean, CheckConstraint, Computed, Float, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy import text as sql_text
from sqlalchemy.dialects.postgresql import TSVECTOR, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.food_log_constants import (
    PLACE_ADDRESS_MAX_LENGTH,
    PLACE_CUISINE_MAX_LENGTH,
    PLACE_NAME_MAX_LENGTH,
    PLACE_PROVIDER_REF_MAX_LENGTH,
)
from app.core.place_list_state import PlaceListState
from app.core.place_provider import PlaceProvider
from app.db.base import Base
from app.models.timestamp_mixin import TimestampMixin


class Place(TimestampMixin, Base):
    __tablename__ = "place"
    __table_args__ = (
        CheckConstraint(in_values_sql("provider", PlaceProvider), name="ck_place_provider"),
        CheckConstraint(in_values_sql("list_state", PlaceListState, nullable=True), name="ck_place_list_state"),
        # A manual place has no OpenStreetMap ref; every other place has one.
        CheckConstraint("(provider = 'manual') = (provider_ref IS NULL)", name="ck_place_provider_ref"),
        CheckConstraint(length_between_sql("name", PLACE_NAME_MAX_LENGTH), name="ck_place_name_length"),
        # A range check passes on NULL, so a place with no position (a typed-in one saved with no fix) is allowed.
        CheckConstraint("lat BETWEEN -90 AND 90", name="ck_place_lat_range"),
        CheckConstraint("lng BETWEEN -180 AND 180", name="ck_place_lng_range"),
        # A position is both numbers or neither, and only a manual place may have none.
        CheckConstraint("(lat IS NULL) = (lng IS NULL)", name="ck_place_coordinates_paired"),
        CheckConstraint("provider = 'manual' OR lat IS NOT NULL", name="ck_place_osm_has_coordinates"),
        UniqueConstraint("id", "user_id", name="uq_place_id_user"),
        UniqueConstraint("user_id", "client_id", name="uq_place_user_client_id"),
        # One row per OpenStreetMap element per user.
        Index(
            "uq_place_user_provider_ref",
            "user_id",
            "provider",
            "provider_ref",
            unique=True,
            postgresql_where=sql_text("provider_ref IS NOT NULL"),
        ),
        Index("ix_place_search", "search", postgresql_using="gin"),
        Index("ix_place_user_list_state", "user_id", "list_state", postgresql_where=sql_text("list_state IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), nullable=False,
    )
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    provider: Mapped[str] = mapped_column(String(16), nullable=False)
    provider_ref: Mapped[str | None] = mapped_column(String(PLACE_PROVIDER_REF_MAX_LENGTH), nullable=True)
    name: Mapped[str] = mapped_column(String(PLACE_NAME_MAX_LENGTH), nullable=False)
    address: Mapped[str | None] = mapped_column(String(PLACE_ADDRESS_MAX_LENGTH), nullable=True)
    cuisine: Mapped[str | None] = mapped_column(String(PLACE_CUISINE_MAX_LENGTH), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    list_state: Mapped[str | None] = mapped_column(String(16), nullable=True)
    never_nudge: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=sql_text("false"),
    )
    search: Mapped[str] = mapped_column(
        TSVECTOR, Computed("to_tsvector('english', name)", persisted=True), nullable=False,
    )

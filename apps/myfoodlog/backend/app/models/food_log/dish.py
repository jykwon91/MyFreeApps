"""One dish eaten on a visit.

``source`` says who wrote it: the extractor (from a spoken note, replaced wholesale when the note is
re-extracted) or the owner. ``client_id`` is the phone's own id, unique per user. ``(visit_id, user_id)`` is a
composite foreign key to ``visit(id, user_id)`` (ON DELETE CASCADE); ``(id, visit_id, user_id)`` is unique so a
photo can point at a dish of its own visit and user. ``search`` is a generated tsvector over the name.
"""
import uuid

from platform_shared.core.sql_check import in_values_sql, length_between_sql
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Computed,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import TSVECTOR, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.dish_source import DishSource
from app.core.food_log_constants import DISH_NAME_MAX_LENGTH
from app.core.reaction import Reaction
from app.db.base import Base
from app.models.timestamp_mixin import TimestampMixin


class Dish(TimestampMixin, Base):
    __tablename__ = "dish"
    __table_args__ = (
        CheckConstraint(in_values_sql("reaction", Reaction, nullable=True), name="ck_dish_reaction"),
        CheckConstraint(in_values_sql("source", DishSource), name="ck_dish_source"),
        CheckConstraint(length_between_sql("name", DISH_NAME_MAX_LENGTH), name="ck_dish_name_length"),
        UniqueConstraint("id", "user_id", name="uq_dish_id_user"),
        # So a photo's (dish, visit, user) can reference the dish with a composite key.
        UniqueConstraint("id", "visit_id", "user_id", name="uq_dish_id_visit_user"),
        UniqueConstraint("user_id", "client_id", name="uq_dish_user_client_id"),
        ForeignKeyConstraint(
            ["visit_id", "user_id"], ["visit.id", "visit.user_id"], name="fk_dish_visit_user", ondelete="CASCADE",
        ),
        Index("ix_dish_visit_user", "visit_id", "user_id"),
        Index("ix_dish_search", "search", postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), nullable=False,
    )
    visit_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(DISH_NAME_MAX_LENGTH), nullable=False)
    reaction: Mapped[str | None] = mapped_column(String(16), nullable=True)
    order_again: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    source: Mapped[str] = mapped_column(String(16), nullable=False, default=DishSource.MANUAL.value)
    search: Mapped[str] = mapped_column(
        TSVECTOR, Computed("to_tsvector('english', name)", persisted=True), nullable=False,
    )

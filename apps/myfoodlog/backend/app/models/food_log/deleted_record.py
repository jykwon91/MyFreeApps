"""The ``client_id`` of a place, visit, dish or photo the owner deleted, so a stale create can't bring it back.

A phone that was offline when a record was deleted may still send its creation. Without this row the create
would look new and resurrect the record (and a photo's files), so every create checks it and answers 410 Gone.
Only the id is kept, no content. Deleting a place, visit or dish removes its children with it, and a create
under a parent that is gone is a 404 already, so only the record deleted on its own is written. A merged place
is not deleted (``place_merge`` covers it). The rows go with the user (ON DELETE CASCADE) and are not exported:
they are bookkeeping, not data the owner entered.
"""
import uuid

from platform_shared.core.sql_check import in_values_sql
from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.deleted_entity import DeletedEntity
from app.db.base import Base
from app.models.timestamp_mixin import TimestampMixin


class DeletedRecord(TimestampMixin, Base):
    __tablename__ = "deleted_record"
    __table_args__ = (
        CheckConstraint(in_values_sql("entity", DeletedEntity), name="ck_deleted_record_entity"),
        UniqueConstraint("user_id", "entity", "client_id", name="uq_deleted_record_user_entity_client"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), nullable=False,
    )
    entity: Mapped[str] = mapped_column(String(16), nullable=False)
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)

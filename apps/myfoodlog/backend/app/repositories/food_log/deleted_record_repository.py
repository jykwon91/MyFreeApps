"""Data access for the ``client_id`` of deleted records. Every read and write is scoped to one user."""
import uuid
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deleted_entity import DeletedEntity
from app.models.food_log.deleted_record import DeletedRecord


async def add(db: AsyncSession, user_id: uuid.UUID, entity: DeletedEntity, client_ids: Sequence[uuid.UUID]) -> None:
    """Remember these ``client_id`` values as deleted; one already remembered stays as it is."""
    if not client_ids:
        return
    rows = [{"user_id": user_id, "entity": entity.value, "client_id": client_id} for client_id in client_ids]
    await db.execute(insert(DeletedRecord).values(rows).on_conflict_do_nothing())


async def exists(db: AsyncSession, user_id: uuid.UUID, entity: DeletedEntity, client_id: uuid.UUID) -> bool:
    result = await db.execute(
        select(DeletedRecord.id).where(
            DeletedRecord.user_id == user_id, DeletedRecord.entity == entity.value, DeletedRecord.client_id == client_id,
        ),
    )
    return result.first() is not None

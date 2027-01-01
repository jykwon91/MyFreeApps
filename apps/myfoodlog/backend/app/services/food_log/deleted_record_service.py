"""Refuse a create for a record the owner has deleted.

Called inside the create's own transaction, after the insert: a delete that commits while the insert waits for
the row it is deleting is seen here, and the raise rolls the insert back. Checking only before the insert would
let that create resurrect the record.
"""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deleted_entity import DeletedEntity
from app.core.record_deleted_error import RecordDeletedError
from app.repositories.food_log import deleted_record_repository


async def refuse_if_deleted(db: AsyncSession, user_id: uuid.UUID, entity: DeletedEntity, client_id: uuid.UUID) -> None:
    if await deleted_record_repository.exists(db, user_id, entity, client_id):
        raise RecordDeletedError

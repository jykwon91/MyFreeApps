"""What the daily upload limit needs from the documents table: the lock and the files still waiting."""
import uuid
from datetime import datetime, timedelta, timezone

from platform_shared.db.advisory_lock import lock_scope_bigint
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.document_constants import EXTRACTION_CLAIM_LIFETIME_SECONDS
from app.models.documents.document import Document


async def lock_uploads_of_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Held until the transaction ends, so two uploads can't both take the last of the daily limit."""
    if db.get_bind().dialect.name != "postgresql":
        return
    await lock_scope_bigint(db, f"document_uploads:{user_id}")


async def count_waiting_to_be_read(db: AsyncSession, user_id: uuid.UUID) -> int:
    """Files this person uploaded, in any organization, that Claude has still to read.

    A claim older than its lifetime was left by a worker that died, so that file
    isn't being read (``document_read_state.is_claimed_by_worker``).
    """
    stale_before = datetime.now(timezone.utc) - timedelta(seconds=EXTRACTION_CLAIM_LIFETIME_SECONDS)
    result = await db.execute(
        select(func.count())
        .select_from(Document)
        .where(
            Document.user_id == user_id,
            or_(
                Document.status == "processing",
                (Document.status == "extracting") & (Document.updated_at > stale_before),
            ),
            Document.is_escrow_paid.is_(False),
            Document.deleted_at.is_(None),
        )
    )
    return result.scalar_one()

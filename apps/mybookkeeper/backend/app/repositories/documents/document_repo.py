"""Document repository — file-storage queries only.

Financial queries (dedup by vendor/date, summary aggregations) now live in
transaction_repo and booking_statement_repo.
"""
import uuid
from collections.abc import Sequence
from datetime import datetime, timedelta, timezone

from platform_shared.db.advisory_lock import lock_scope_bigint
from sqlalchemy import Select, or_, select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import undefer

from platform_shared.repositories import soft_delete as _soft_delete
from platform_shared.repositories.audited_writes import update_rows

from app.core.document_constants import DOCUMENT_IN_PROGRESS_STATUSES, EXTRACTION_CLAIM_LIFETIME_SECONDS
from app.core.document_list_constants import DOCUMENT_NOT_IN_LIBRARY_STATUSES
from app.models.documents.document import Document


async def list_filtered(
    db: AsyncSession,
    organization_id: uuid.UUID,
    *,
    property_id: uuid.UUID | None = None,
    status: str | None = None,
    exclude_processing: bool | None = None,
    limit: int | None = None,
    offset: int | None = None,
) -> Sequence[Document]:
    stmt = (
        select(Document)
        .where(Document.organization_id == organization_id, Document.deleted_at.is_(None))
    )

    if exclude_processing:
        stmt = stmt.where(Document.status.notin_(DOCUMENT_NOT_IN_LIBRARY_STATUSES))
    if property_id is not None:
        stmt = stmt.where(Document.property_id == property_id)
    if status is not None:
        stmt = stmt.where(Document.status == status)

    stmt = stmt.order_by(Document.created_at.desc())

    if offset is not None:
        stmt = stmt.offset(offset)
    if limit is not None:
        stmt = stmt.limit(limit)

    result = await db.execute(stmt)
    return result.scalars().all()


async def _first(
    db: AsyncSession, stmt: Select[tuple[Document]], *, include_deleted: bool, for_update: bool,
) -> Document | None:
    if not include_deleted:
        stmt = stmt.where(Document.deleted_at.is_(None))
    if for_update:
        stmt = stmt.with_for_update(key_share=True)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_by_id(
    db: AsyncSession,
    document_id: uuid.UUID,
    organization_id: uuid.UUID,
    *,
    include_deleted: bool = False,
    for_update: bool = False,
) -> Document | None:
    """Fetch an organization's document. Soft-deleted rows are hidden unless asked for."""
    stmt = select(Document).where(
        Document.id == document_id,
        Document.organization_id == organization_id,
    )
    return await _first(db, stmt, include_deleted=include_deleted, for_update=for_update)


async def get_by_id_internal(
    db: AsyncSession,
    document_id: uuid.UUID,
    *,
    include_deleted: bool = False,
    for_update: bool = False,
) -> Document | None:
    """Fetch a document without user scoping. For worker/internal use only."""
    stmt = select(Document).where(Document.id == document_id)
    return await _first(db, stmt, include_deleted=include_deleted, for_update=for_update)


async def get_by_id_with_content(
    db: AsyncSession,
    document_id: uuid.UUID,
    organization_id: uuid.UUID,
    *,
    include_deleted: bool = False,
    for_update: bool = False,
) -> Document | None:
    stmt = (
        select(Document)
        .options(undefer(Document.file_content))
        .where(Document.id == document_id, Document.organization_id == organization_id)
    )
    return await _first(db, stmt, include_deleted=include_deleted, for_update=for_update)


async def get_by_id_with_content_internal(
    db: AsyncSession,
    document_id: uuid.UUID,
    *,
    include_deleted: bool = False,
    for_update: bool = False,
) -> Document | None:
    """Fetch a document with file content, without user scoping. Worker/internal use only."""
    stmt = (
        select(Document)
        .options(undefer(Document.file_content))
        .where(Document.id == document_id)
    )
    return await _first(db, stmt, include_deleted=include_deleted, for_update=for_update)


async def list_active_by_ids_for_update(
    db: AsyncSession, document_ids: list[uuid.UUID], organization_id: uuid.UUID
) -> Sequence[Document]:
    """Lock and return the organization's live documents among ``document_ids``.

    Ordered by id so concurrent callers take their locks in the same order.
    """
    result = await db.execute(
        select(Document)
        .where(
            Document.id.in_(document_ids),
            Document.organization_id == organization_id,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.id)
        .with_for_update(key_share=True)
    )
    return result.scalars().all()


async def list_failed_by_name_for_update(
    db: AsyncSession, organization_id: uuid.UUID, file_name: str
) -> Sequence[Document]:
    """Lock the organization's live failed documents with this file name."""
    result = await db.execute(
        select(Document)
        .where(
            Document.organization_id == organization_id,
            Document.file_name == file_name,
            Document.status == "failed",
            Document.deleted_at.is_(None),
        )
        .order_by(Document.id)
        .with_for_update(key_share=True)
    )
    return result.scalars().all()


async def list_unfinished_in_batch_for_update(
    db: AsyncSession, organization_id: uuid.UUID, batch_id: str
) -> Sequence[Document]:
    """Lock the live documents in a batch that are queued or claimed for extraction."""
    result = await db.execute(
        select(Document)
        .where(
            Document.organization_id == organization_id,
            Document.batch_id == batch_id,
            Document.status.in_(DOCUMENT_IN_PROGRESS_STATUSES),
            Document.deleted_at.is_(None),
        )
        .order_by(Document.id)
        .with_for_update(key_share=True)
    )
    return result.scalars().all()


async def list_by_status(
    db: AsyncSession, organization_id: uuid.UUID, status: str
) -> Sequence[Document]:
    result = await db.execute(
        select(Document)
        .where(Document.organization_id == organization_id, Document.status == status)
        .order_by(Document.created_at.asc())
    )
    return result.scalars().all()


async def create(db: AsyncSession, document: Document) -> Document:
    db.add(document)
    await db.flush()
    return document


async def refresh(db: AsyncSession, document: Document) -> None:
    await db.refresh(document)


async def soft_delete_by_user(
    db: AsyncSession, organization_id: uuid.UUID, document_ids: list[uuid.UUID],
) -> None:
    """Soft-delete documents a user removed, dropping any file bytes held in the database."""
    if not document_ids:
        return
    await update_rows(
        db,
        Document,
        Document.organization_id == organization_id,
        Document.id.in_(document_ids),
        values={"status": "deleted", "deleted_at": datetime.now(timezone.utc), "file_content": None},
    )


async def soft_delete_still_failed(
    db: AsyncSession, organization_id: uuid.UUID, document_ids: list[uuid.UUID],
) -> list[str]:
    """Soft-delete those of the documents that are still ``failed``.

    A document re-extracted meanwhile (back to processing) is left alone.
    Returns the storage keys of the documents actually deleted.
    """
    if not document_ids:
        return []
    deleted = await update_rows(
        db,
        Document,
        Document.organization_id == organization_id,
        Document.id.in_(document_ids),
        Document.status == "failed",
        values={"status": "deleted", "deleted_at": datetime.now(timezone.utc), "file_content": None},
    )
    return [doc.file_storage_key for doc in deleted if doc.file_storage_key]


async def soft_delete_duplicate(db: AsyncSession, document: Document) -> None:
    """Hide a redundant upload nothing cites. Keeps its bytes."""
    document.status = "deleted"
    await _soft_delete(db, document)


async def find_by_content_hash(
    db: AsyncSession, organization_id: uuid.UUID, content_hash: str
) -> Document | None:
    """Find a non-deleted document with the same content hash."""
    result = await db.execute(
        select(Document).where(
            Document.organization_id == organization_id,
            Document.content_hash == content_hash,
            Document.deleted_at.is_(None),
        ).limit(1)
    )
    return result.scalar_one_or_none()


async def any_with_storage_keys(
    db: AsyncSession, organization_id: uuid.UUID, storage_keys: list[str],
) -> bool:
    """Whether any document row, deleted or not, points at one of these objects."""
    result = await db.execute(
        select(Document.id).where(
            Document.organization_id == organization_id,
            Document.file_storage_key.in_(storage_keys),
        ).limit(1)
    )
    return result.first() is not None


def _live_batch_with_content_hash(organization_id: uuid.UUID, batch_content_hash: str) -> Select[tuple[Document]]:
    return (
        select(Document)
        .where(
            Document.organization_id == organization_id,
            Document.batch_content_hash == batch_content_hash,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.created_at, Document.id)
    )


async def list_by_batch_content_hash(
    db: AsyncSession, organization_id: uuid.UUID, batch_content_hash: str
) -> Sequence[Document]:
    """The live documents unpacked from a zip with this hash, oldest first. No lock."""
    result = await db.execute(_live_batch_with_content_hash(organization_id, batch_content_hash))
    return result.scalars().all()


async def list_by_batch_content_hash_for_update(
    db: AsyncSession, organization_id: uuid.UUID, batch_content_hash: str
) -> Sequence[Document]:
    """Lock the live documents unpacked from a zip with this hash, oldest first."""
    result = await db.execute(
        _live_batch_with_content_hash(organization_id, batch_content_hash).with_for_update(key_share=True)
    )
    return result.scalars().all()


async def claim_next_processing(
    db: AsyncSession, user_id: uuid.UUID | None = None
) -> Document | None:
    """Claim the next document with status='processing' (including retry-eligible), mark it 'extracting', and commit."""
    now = datetime.now(timezone.utc)
    stmt = (
        select(Document)
        .where(
            Document.status == "processing",
            Document.deleted_at.is_(None),
            or_(Document.next_retry_at.is_(None), Document.next_retry_at <= now),
        )
        .order_by(Document.created_at.asc())
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if user_id is not None:
        stmt = stmt.where(Document.user_id == user_id)
    result = await db.execute(stmt)
    doc = result.scalar_one_or_none()
    if doc:
        doc.status = "extracting"
        await db.commit()
    return doc


async def get_processing_user_ids(db: AsyncSession) -> list[uuid.UUID]:
    """Get distinct user IDs that have documents in 'processing' status (including retry-eligible)."""
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(Document.user_id)
        .where(
            Document.status == "processing",
            or_(Document.next_retry_at.is_(None), Document.next_retry_at <= now),
        )
        .distinct()
    )
    return [row[0] for row in result.all()]


async def get_email_message_ids(
    db: AsyncSession, organization_id: uuid.UUID
) -> set[str]:
    result = await db.execute(
        select(Document.email_message_id).where(
            Document.organization_id == organization_id,
            Document.email_message_id.isnot(None),
        )
    )
    return {row[0] for row in result.all()}


async def get_batch_status_counts(
    db: AsyncSession, organization_id: uuid.UUID, batch_id: str
) -> dict[str, int]:
    """Return {status: count} for the documents in a batch the user hasn't deleted."""
    result = await db.execute(
        select(Document.status, func.count())
        .where(
            Document.organization_id == organization_id,
            Document.batch_id == batch_id,
            Document.deleted_at.is_(None),
        )
        .group_by(Document.status)
    )
    return {row[0]: row[1] for row in result.all()}


async def get_status_counts(db: AsyncSession, organization_id: uuid.UUID) -> dict[str, int]:
    """Return {status: count} for every document in the organization the user hasn't deleted."""
    result = await db.execute(
        select(Document.status, func.count())
        .where(Document.organization_id == organization_id, Document.deleted_at.is_(None))
        .group_by(Document.status)
    )
    return {row[0]: row[1] for row in result.all()}


async def get_by_ids(
    db: AsyncSession, document_ids: list[uuid.UUID],
) -> dict[uuid.UUID, Document]:
    """Batch-fetch documents by ID, leaving out deleted ones. Returns {id: Document} map."""
    if not document_ids:
        return {}
    result = await db.execute(
        select(Document).where(Document.id.in_(document_ids), Document.deleted_at.is_(None))
    )
    return {d.id: d for d in result.scalars().all()}


async def list_by_document_type(
    db: AsyncSession,
    organization_id: uuid.UUID,
    document_type: str,
) -> list[Document]:
    """Find all non-deleted documents of a given type."""
    result = await db.execute(
        select(Document)
        .where(
            Document.organization_id == organization_id,
            Document.document_type == document_type,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.created_at.asc())
    )
    return list(result.scalars().all())


async def reset_to_processing(
    db: AsyncSession,
    document_ids: list[uuid.UUID],
    organization_id: uuid.UUID,
) -> int:
    """Reset documents to processing for re-extraction. Returns count updated."""
    if not document_ids:
        return 0
    return len(await update_rows(
        db,
        Document,
        Document.id.in_(document_ids),
        Document.organization_id == organization_id,
        values={"status": "processing", "error_message": None, "retry_count": 0, "next_retry_at": None},
    ))


async def count_by_status(
    db: AsyncSession,
    organization_id: uuid.UUID,
    status: str,
) -> int:
    """Count non-deleted documents with the given status."""
    result = await db.execute(
        select(func.count())
        .select_from(Document)
        .where(
            Document.organization_id == organization_id,
            Document.status == status,
            Document.deleted_at.is_(None),
        )
    )
    return result.scalar_one()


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


async def count_retry_pending(
    db: AsyncSession,
    organization_id: uuid.UUID,
) -> int:
    """Count non-deleted processing documents that are waiting for a retry."""
    result = await db.execute(
        select(func.count())
        .select_from(Document)
        .where(
            Document.organization_id == organization_id,
            Document.status == "processing",
            Document.next_retry_at.isnot(None),
            Document.deleted_at.is_(None),
        )
    )
    return result.scalar_one()


async def reset_failed_retryable(
    db: AsyncSession,
    organization_id: uuid.UUID,
    max_retries: int,
) -> int:
    """Reset failed documents whose retry_count is below max_retries back to processing.

    Returns count of documents reset.
    """
    return len(await update_rows(
        db,
        Document,
        Document.organization_id == organization_id,
        Document.status == "failed",
        Document.retry_count < max_retries,
        Document.deleted_at.is_(None),
        values={"status": "processing", "next_retry_at": None, "error_message": None},
    ))

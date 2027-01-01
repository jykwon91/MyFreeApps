import uuid
from collections.abc import Sequence

from platform_shared.repositories.audited_writes import delete_rows
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.extraction.extraction import Extraction
from app.models.transactions.transaction_document import TransactionDocument


async def create(db: AsyncSession, extraction: Extraction) -> Extraction:
    db.add(extraction)
    await db.flush()
    return extraction


async def get_by_document(
    db: AsyncSession, document_id: uuid.UUID
) -> Sequence[Extraction]:
    result = await db.execute(
        select(Extraction)
        .where(Extraction.document_id == document_id)
        .order_by(Extraction.created_at.desc())
    )
    return result.scalars().all()


async def get_latest_by_document(
    db: AsyncSession, document_id: uuid.UUID
) -> Extraction | None:
    result = await db.execute(
        select(Extraction)
        .where(Extraction.document_id == document_id)
        .order_by(Extraction.created_at.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def update_status(
    db: AsyncSession,
    extraction: Extraction,
    status: str,
    error_message: str | None = None,
) -> None:
    extraction.status = status
    extraction.error_message = error_message
    await db.flush()


async def get_document_type(
    db: AsyncSession, extraction_id: uuid.UUID
) -> str | None:
    """Get the document_type of an extraction by ID."""
    result = await db.execute(
        select(Extraction.document_type).where(Extraction.id == extraction_id)
    )
    return result.scalar_one_or_none()


async def list_linked_document_types(
    db: AsyncSession, transaction_id: uuid.UUID
) -> list[str]:
    """The document types of every extraction linked to a transaction."""
    result = await db.execute(
        select(Extraction.document_type)
        .join(TransactionDocument, TransactionDocument.extraction_id == Extraction.id)
        .where(TransactionDocument.transaction_id == transaction_id, Extraction.document_type.is_not(None))
    )
    return list(result.scalars().all())


async def get_document_id(
    db: AsyncSession, extraction_id: uuid.UUID
) -> uuid.UUID | None:
    """Get the document_id of an extraction by ID."""
    result = await db.execute(
        select(Extraction.document_id).where(Extraction.id == extraction_id)
    )
    return result.scalar_one_or_none()


async def get_document_ids_by_extraction(
    db: AsyncSession, document_ids: list[uuid.UUID],
) -> dict[uuid.UUID, uuid.UUID]:
    """Each extraction of these documents, with the document it read."""
    if not document_ids:
        return {}
    rows = await db.execute(
        select(Extraction.id, Extraction.document_id).where(Extraction.document_id.in_(document_ids)),
    )
    return {extraction_id: document_id for extraction_id, document_id in rows}


async def delete_by_document_ids(
    db: AsyncSession,
    document_ids: list[uuid.UUID],
) -> int:
    """Delete all extractions for given document IDs. Returns how many went."""
    if not document_ids:
        return 0
    return len(await delete_rows(db, Extraction, Extraction.document_id.in_(document_ids)))

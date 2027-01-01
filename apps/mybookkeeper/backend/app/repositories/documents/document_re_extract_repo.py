"""Queries for reading an organization's documents again from scratch."""
import uuid

from platform_shared.repositories.audited_writes import update_rows
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.transactions.transaction import Transaction


async def list_by_document_type(
    db: AsyncSession,
    organization_id: uuid.UUID,
    document_type: str,
    *,
    tax_year: int | None = None,
) -> list[Document]:
    """Find all non-deleted documents of a given type, or those that booked a
    transaction in ``tax_year``."""
    stmt = select(Document).where(
        Document.organization_id == organization_id,
        Document.document_type == document_type,
        Document.deleted_at.is_(None),
    )
    if tax_year is not None:
        stmt = stmt.where(Document.id.in_(
            select(Extraction.document_id)
            .join(Transaction, Transaction.extraction_id == Extraction.id)
            .where(Transaction.tax_year == tax_year, Transaction.organization_id == organization_id),
        ))
    result = await db.execute(stmt.order_by(Document.created_at.asc()))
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

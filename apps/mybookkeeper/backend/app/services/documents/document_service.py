"""Document service — file-storage operations (delete, replace, re-extract, cancel batch)."""
import logging
import uuid

from app.core.commit_outcome_constants import OUTCOME_CHECK_LOCK_TIMEOUT_MS
from app.core.config import settings
from app.core.context import RequestContext
from app.core.storage import get_storage
from app.core.upload_size_messages import document_too_large_message
from app.db.session import unit_of_work
from app.models.documents.document import Document
from app.models.responses.document_delete_result import DocumentDeleteResult
from app.repositories import document_repo, lock_timeout_repo, transaction_repo
from app.services.documents.document_errors import DocumentBeingReadError
from app.services.documents.document_mime_type import stored_document_mime_type
from app.services.documents.document_read_state import (
    is_being_read,
    is_claimed_by_worker,
)
from app.services.documents.document_upload_service import clean_document_file
from app.services.extraction.extractor_service import (
    detect_file_type,
    unsupported_file_message,
)
from platform_shared.schemas.storage.new_stored_object import NewStoredObject
from platform_shared.services.storage.committed_write_guard import CommittedWriteGuard
from platform_shared.services.storage.object_upload import upload_objects
from platform_shared.services.storage.rows_present import RowsPresent
from platform_shared.services.storage.stored_object_cleanup import delete_stored_files

logger = logging.getLogger(__name__)


async def delete_documents(
    ctx: RequestContext, document_ids: list[uuid.UUID],
) -> DocumentDeleteResult:
    """Soft-delete the organization's live documents; the one path behind single and bulk delete.

    Documents still being read by extraction are refused. Stored files are removed
    only after the database commit, so a failed commit never loses a file.
    """
    requested = list(dict.fromkeys(document_ids))
    being_read: list[uuid.UUID] = []
    deletable: list[uuid.UUID] = []
    storage_keys: list[str] = []

    async with unit_of_work() as db:
        live = {
            doc.id: doc
            for doc in await document_repo.list_active_by_ids_for_update(
                db, requested, ctx.organization_id,
            )
        }
        for document_id in requested:
            doc = live.get(document_id)
            if doc is None:
                continue
            if is_being_read(doc):
                being_read.append(document_id)
                continue
            if doc.file_storage_key:
                storage_keys.append(doc.file_storage_key)
            deletable.append(document_id)
        await document_repo.soft_delete_by_user(db, ctx.organization_id, deletable)

    await delete_stored_files(get_storage(), storage_keys)
    return DocumentDeleteResult(
        deleted=deletable,
        not_found=[i for i in requested if i not in live],
        being_read=being_read,
    )


async def replace_file(
    ctx: RequestContext, document_id: uuid.UUID,
    content: bytes, filename: str, content_type: str,
) -> None:
    if len(content) > settings.max_upload_size_bytes:
        raise ValueError(document_too_large_message())

    file_type = detect_file_type(filename, content_type)
    if file_type == "unknown":
        raise ValueError(unsupported_file_message(filename))

    content = await clean_document_file(content, filename)
    mime_type = stored_document_mime_type(content, file_type)

    # Refuse early, before anything is stored; checked again under the lock.
    async with unit_of_work() as db:
        _replaceable(await document_repo.get_by_id(db, document_id, ctx.organization_id))

    # The new file goes to storage before the transaction, so the row lock is
    # never held while it uploads.
    storage = get_storage()
    new_key = storage.generate_key(str(ctx.organization_id), filename)
    await upload_objects(storage, [NewStoredObject(new_key, content, mime_type)])
    async with CommittedWriteGuard(
        storage, [new_key], _points_at_file_check(ctx.organization_id, document_id, new_key),
    ) as guard:
        async with unit_of_work() as db:
            doc = _replaceable(await document_repo.get_by_id_with_content(
                db, document_id, ctx.organization_id, for_update=True,
            ))
            guard.set_superseded([doc.file_storage_key] if doc.file_storage_key else [])
            doc.file_content = None
            doc.file_storage_key = new_key
            doc.file_name = filename
            doc.file_type = file_type
            doc.file_mime_type = mime_type
            guard.rows_written()


def _replaceable(doc: Document | None) -> Document:
    if doc is None:
        raise ValueError("Document not found")
    if is_being_read(doc):
        raise DocumentBeingReadError()
    return doc


def _points_at_file_check(
    organization_id: uuid.UUID, document_id: uuid.UUID, storage_key: str,
) -> RowsPresent:
    """Whether the document now points at ``storage_key``.

    Takes the row lock first (bounded by a lock timeout), which waits for the
    original transaction to finish; a timeout or any error leaves the outcome
    unknown.
    """

    async def rows_present() -> bool:
        async with unit_of_work() as db:
            await lock_timeout_repo.set_local_lock_timeout(db, OUTCOME_CHECK_LOCK_TIMEOUT_MS)
            doc = await document_repo.get_by_id(
                db, document_id, organization_id, include_deleted=True, for_update=True,
            )
        return doc is not None and doc.file_storage_key == storage_key

    return rows_present


async def re_extract_document(
    ctx: RequestContext, document_id: uuid.UUID
) -> bool:
    """Reset a document to processing so the worker re-extracts it. Returns False if not found."""
    async with unit_of_work() as db:
        doc = await document_repo.get_by_id_with_content(
            db, document_id, ctx.organization_id, for_update=True,
        )
        if not doc:
            return False
        if not doc.file_content and not doc.file_storage_key:
            raise ValueError("Document has no file content to re-extract")
        if is_being_read(doc):
            raise DocumentBeingReadError()
        doc.status = "processing"
        doc.error_message = None
        return True


async def set_escrow_paid(
    ctx: RequestContext, document_id: uuid.UUID, escrow_paid: bool,
) -> dict:
    """Toggle the reference-only flag. When enabled, soft-deletes linked transactions
    (unmarking does not restore them), except bank-linked ones, which are the
    bank's record. Refused while the document is being read.

    Returns {"is_escrow_paid": bool, "transactions_removed": int, "transactions_kept": int}.
    """
    async with unit_of_work() as db:
        doc = await document_repo.get_by_id(
            db, document_id, ctx.organization_id, for_update=True,
        )
        if not doc:
            raise ValueError("Document not found")
        if is_being_read(doc):
            raise DocumentBeingReadError()

        doc.is_escrow_paid = escrow_paid
        transactions_removed = 0
        transactions_kept = 0

        if escrow_paid:
            deleted_txns, kept_txns = await transaction_repo.soft_delete_by_document_id(
                db, document_id, ctx.organization_id,
            )
            transactions_removed = len(deleted_txns)
            transactions_kept = len(kept_txns)
            if transactions_removed > 0:
                logger.info(
                    "Escrow-paid: soft-deleted %d transactions for doc %s",
                    transactions_removed, document_id,
                )

    return {
        "is_escrow_paid": escrow_paid,
        "transactions_removed": transactions_removed,
        "transactions_kept": transactions_kept,
    }


async def cancel_batch(ctx: RequestContext, batch_id: str) -> int:
    """Cancel a batch's queued documents. Returns the count cancelled.

    A document a live worker has claimed is left to finish: it is being read.
    """
    storage_keys: list[str] = []
    async with unit_of_work() as db:
        unfinished = await document_repo.list_unfinished_in_batch_for_update(
            db, ctx.organization_id, batch_id,
        )
        cancellable = [d for d in unfinished if not is_claimed_by_worker(d)]
        storage_keys = [d.file_storage_key for d in cancellable if d.file_storage_key]
        await document_repo.soft_delete_by_user(db, ctx.organization_id, [d.id for d in cancellable])

    await delete_stored_files(get_storage(), storage_keys)
    return len(cancellable)

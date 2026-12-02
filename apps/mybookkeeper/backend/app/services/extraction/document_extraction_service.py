"""Extraction orchestrator — coordinates load → extract → map → persist pipeline."""
import logging
import uuid
from dataclasses import replace

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core import async_storage

from app.core.context import RequestContext, worker_context
from app.core.document_constants import (
    HELD_CONFIRMATION_SOURCE_TYPE,
    PAYMENT_CONFIRMATION_DOCUMENT_TYPE,
)
from app.core.storage import get_storage
from app.core.tags import transaction_type_for_category
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.responses.upload_result import UploadResult
from app.repositories import document_repo, extraction_repo, property_repo, booking_statement_repo, usage_log_repo
from app.repositories.tax import tax_return_repo
from app.services.extraction.claude_service import extract_from_text, extract_from_image
from app.services.extraction.dedup_service import evaluate_dedup
from app.services.extraction.dedup_resolution_service import resolve_and_link
from app.services.system.event_service import record_event
from app.mappers.extraction_mapper import map_single_item, sanitize_extraction_tags, MappedItem
from app.services.extraction.property_matcher_service import resolve_property_id
from app.services.extraction.extractor_service import (
    extract_text_from_pdf,
    extract_text_from_docx,
    extract_text_from_spreadsheet,
)
from app.core.tax_return_enums import TAX_RETURN_STATUS_FILED
from platform_shared.extraction import ExtractionParseError, ExtractionTruncatedError
from app.mappers.booking_statement_mapper import build_booking_statements_from_line_items
from app.mappers.document_type_mapper import (
    extraction_record_type,
    has_recordable_expense,
    hold_confirmation_for_review,
    is_payment_confirmation_item,
)
from app.mappers.tax_form_mapper import normalize_tax_doc_type, build_tax_form_data
from app.mappers.transaction_mapper import build_transaction_from_mapped_item
from app.mappers.cost_basis_lot_mapper import build_cost_basis_lot_from_mapped_item
from app.repositories.tax import cost_basis_lot_repo
from app.services.transactions.reconciliation_service import reconcile_year_end
from app.services.tax.tax_extraction_service import is_tax_source_document, process_tax_document
from app.services.tax.tax_recompute_service import recompute as recompute_tax_return
from app.services.classification.rule_engine import classify
from app.services.transactions.category_tax_fields import property_classification_of, refile_tax_fields

logger = logging.getLogger(__name__)



def _has_useful_extraction(extraction: dict) -> bool:
    """Check if Claude returned at least one document with a vendor or amount, or reservations."""
    if extraction.get("document_type") == "year_end_statement" and extraction.get("reservations"):
        return True
    return any(
        data.get("vendor") or data.get("amount")
        for data in extraction.get("data", [])
    )




async def _load_document_for_extraction(
    document_id: uuid.UUID,
) -> tuple[bytes, str, str, str, uuid.UUID, uuid.UUID, uuid.UUID | None, bool] | None:
    """Load document file content for extraction (read-only session).

    Returns (content, filename, content_type, file_type, organization_id, user_id, property_id, is_escrow_paid),
    or None when the document no longer exists or was deleted.
    """
    async with AsyncSessionLocal() as db:
        doc = await document_repo.get_by_id_with_content_internal(db, document_id)
        if not doc:
            return None

        content: bytes | None = None
        if doc.file_storage_key:
            content = await async_storage.download_file(get_storage(), doc.file_storage_key)
        else:
            content = doc.file_content

        if not content:
            raise ValueError(f"Document {document_id} has no file content")

        return (
            content,
            doc.file_name or "",
            doc.file_mime_type or "",
            doc.file_type or "",
            doc.organization_id,
            doc.user_id,
            doc.property_id,
            doc.is_escrow_paid,
        )


async def _run_claude_extraction(
    content: bytes, filename: str, content_type: str, file_type: str,
    user_id: uuid.UUID, document_id: uuid.UUID,
    property_classification: str | None = None,
) -> dict:
    """Route file to the appropriate Claude extraction method."""
    kw = dict(user_id=user_id, filename=filename, property_classification=property_classification)
    if file_type == "image":
        return await extract_from_image(content, content_type or "image/jpeg", **kw)
    if file_type == "pdf":
        text = await extract_text_from_pdf(content)
        if text and len(text) >= 50:
            try:
                extraction = await extract_from_text(text, **kw)
            except ExtractionTruncatedError:
                # Cut off at the output limit: the document has more line items
                # than one reply holds, and a vision read would produce the
                # same reply. The worker fails it at once and says why.
                raise
            except ExtractionParseError:
                logger.info(
                    "Text extraction reply was unreadable for %s, retrying with vision",
                    document_id,
                )
                return await extract_from_image(content, "application/pdf", **kw)
            if not _has_useful_extraction(extraction):
                logger.info(
                    "Text extraction produced poor results for %s, retrying with vision",
                    document_id,
                )
                return await extract_from_image(content, "application/pdf", **kw)
            return extraction
        return await extract_from_image(content, "application/pdf", **kw)
    if file_type == "docx":
        text = await extract_text_from_docx(content)
        return await extract_from_text(text, **kw)
    if file_type == "spreadsheet":
        text = await extract_text_from_spreadsheet(content, filename)
        return await extract_from_text(text, **kw)
    raise ValueError("Unsupported file type")


async def _record_usage(db: AsyncSession, ctx: RequestContext, file_type: str, extraction: dict) -> None:
    await usage_log_repo.create(
        db, ctx.organization_id, ctx.user_id, file_type, extraction.get("tokens", 0),
        input_tokens=extraction.get("input_tokens", 0),
        output_tokens=extraction.get("output_tokens", 0),
        model_name=extraction.get("model_name"),
    )


def _apply_mapped_item_to_doc(doc: Document, item: MappedItem) -> None:
    """Mark document as completed after extraction. Financial data lives in transactions."""
    doc.property_id = item.property_id
    doc.document_type = item.document_type
    doc.status = "completed"


def _create_doc_from_item(
    item: MappedItem,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    filename: str,
    file_type: str,
    content: bytes,
    content_type: str,
) -> Document:
    """Create a new Document shell for a multi-item extraction. Financial data lives in transactions."""
    return Document(
        organization_id=organization_id,
        user_id=user_id,
        property_id=item.property_id,
        file_name=filename,
        file_type=file_type,
        document_type=item.document_type,
        file_content=content,
        file_mime_type=content_type,
        source="upload",
        status="completed",
    )


async def process_document(document_id: uuid.UUID) -> UploadResult:
    """Run Claude extraction on a queued document. Called by the upload worker."""
    # Phase 1: Load file content (read-only, short session)
    loaded = await _load_document_for_extraction(document_id)
    if loaded is None:
        logger.info("Document %s was deleted before extraction; skipping", document_id)
        return UploadResult(discarded=True)
    content, filename, content_type, file_type, organization_id, user_id, property_id, is_escrow_paid = loaded
    ctx = worker_context(organization_id, user_id)

    # Escrow-paid documents are reference-only — skip extraction entirely
    if is_escrow_paid:
        async with unit_of_work() as db:
            doc = await document_repo.get_by_id(db, document_id, ctx.organization_id)
            if doc:
                doc.status = "completed"
        return UploadResult()

    # Look up property classification if document has a property assigned
    prop_classification: str | None = None
    if property_id:
        async with AsyncSessionLocal() as db:
            classifications = await property_repo.get_classifications_by_ids(
                db, ctx.organization_id, [property_id],
            )
            prop_classification = classifications.get(property_id)

    # Phase 2: Call Claude (no DB connection held)
    try:
        extraction = await _run_claude_extraction(
            content, filename, content_type, file_type, user_id, document_id,
            property_classification=prop_classification,
        )
    except ValueError as e:
        async with unit_of_work() as db:
            doc_ref = await document_repo.get_by_id(db, document_id, ctx.organization_id)
            if doc_ref:
                # The error's text is not for users: the upload worker stores
                # the reason the document shows when it handles this raise.
                doc_ref.status = "failed"
        try:
            await record_event(
                organization_id, "extraction_failed", "error",
                f"Document {document_id} extraction failed: {str(e)[:200]}",
                {"document_id": str(document_id), "error": str(e)[:500]},
            )
        except Exception:
            logger.exception(
                "Could not record extraction_failed event for document %s",
                document_id,
            )
        raise

    # Phase 3: Persist results (single atomic transaction)
    async with unit_of_work() as db:
        # Locked and re-read: the document may have been deleted, or marked
        # reference-only, while Claude was reading it.
        doc = await document_repo.get_by_id(
            db, document_id, ctx.organization_id, for_update=True,
        )
        if not doc or doc.is_escrow_paid:
            # Claude was already paid for, so the usage is recorded either way.
            await _record_usage(db, ctx, file_type, extraction)
            if doc:
                logger.info(
                    "Document %s was marked reference-only during extraction; discarding results",
                    document_id,
                )
                doc.status = "completed"
            else:
                logger.info(
                    "Document %s was deleted during extraction; discarding results", document_id,
                )
            return UploadResult(discarded=True)

        ext_confidence = extraction.get("data", [{}])[0].get("confidence") if extraction.get("data") else None
        reading_type: str | None = extraction.get("document_type")
        readings: list[dict] = extraction.get("data", [])
        # A payment confirmation with no charge adds nothing to the books.
        items = [
            data for data in readings
            if has_recordable_expense(data) or not is_payment_confirmation_item(data, reading_type)
        ]
        ext_record = Extraction(
            document_id=document_id,
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            status="completed",
            raw_response=extraction,
            confidence=ext_confidence,
            document_type=extraction_record_type(reading_type, items),
            tokens_used=extraction.get("tokens", 0),
        )
        await extraction_repo.create(db, ext_record)

        only_confirmations = reading_type == PAYMENT_CONFIRMATION_DOCUMENT_TYPE or (
            bool(readings) and reading_type != "year_end_statement"
        )
        if only_confirmations and not items:
            doc.document_type = PAYMENT_CONFIRMATION_DOCUMENT_TYPE
            doc.status = "skipped"
            await _record_usage(db, ctx, file_type, extraction)
            logger.info("Skipped payment confirmation document %s", document_id)
            return UploadResult()

        if reading_type == "year_end_statement":
            reconciliation = await reconcile_year_end(
                extraction.get("reservations", []),
                ctx.organization_id,
                ctx.user_id,
                document_id,
                ext_record.id,
                db,
            )
            await _record_usage(db, ctx, file_type, extraction)
            doc.document_type = "year_end_statement"
            doc.status = "completed"
            return UploadResult(reconciliation=reconciliation)

        # --- Phase 3b: Map, dedup, and persist each extraction item ---
        created: list[Document] = []
        skipped = 0
        first_item = True
        linked_existing = False
        is_spreadsheet = file_type == "spreadsheet"

        for data in items:
            held = is_payment_confirmation_item(data, reading_type)
            if held:
                data = data | {"document_type": "invoice"}

            # Resolve property (needs tags first for auto-creation check)
            doc_tags = sanitize_extraction_tags(data.get("tags"))
            resolved_property_id = await resolve_property_id(
                data.get("address"), property_id, ctx.organization_id, db,
                user_id=ctx.user_id, tags=doc_tags,
            )

            # Map extraction item (pure)
            item = map_single_item(data, resolved_property_id)
            if held:
                item = hold_confirmation_for_review(item)

            # Dedup evaluation
            raw_payer = data.get("payer_name")
            decision = await evaluate_dedup(
                db, ctx.organization_id, item.vendor, item.date, item.amount,
                item.line_items, item.property_id,
                exclude_id=document_id,
                file_type=file_type,
                new_document_type=HELD_CONFIRMATION_SOURCE_TYPE if held else item.document_type,
                payer_name=raw_payer if isinstance(raw_payer, str) else None,
            )
            if held and decision.action == "replace":
                # An unapproved row must not take a recorded transaction's place.
                decision = replace(decision, action="skip")

            # Handle document creation/assignment
            if decision.action == "skip":
                skipped += 1
                if first_item:
                    doc.status = "duplicate"
                    first_item = False
                # Link doc to existing transaction as corroborating
                if decision.existing_transaction:
                    await resolve_and_link(db, decision, None, document_id, ext_record.id)
                    linked_existing = True
                continue

            # Assign doc for this item
            if first_item:
                _apply_mapped_item_to_doc(doc, item)
                item_doc = doc
                created.append(doc)
                first_item = False
            elif is_spreadsheet:
                item_doc = doc
            else:
                new_doc = _create_doc_from_item(
                    item, ctx.organization_id, ctx.user_id, filename, file_type, content, content_type,
                )
                item_doc = await document_repo.create(db, new_doc)
                created.append(item_doc)

            # Route 1099-B items to CostBasisLot
            if item.document_type == "1099_b":
                lot = build_cost_basis_lot_from_mapped_item(
                    item, ctx.organization_id, ctx.user_id, ext_record.id,
                )
                if lot:
                    await cost_basis_lot_repo.create(db, lot)
                continue

            # Build transaction (not yet saved — resolve_and_link handles persistence)
            txn = build_transaction_from_mapped_item(
                item, ctx.organization_id, ctx.user_id, ext_record.id,
            )
            if txn:
                override = await classify(
                    db, ctx.organization_id, txn.vendor, txn.category,
                    address=txn.address,
                )
                if override:
                    read_category = txn.category
                    txn.category = override[0]
                    txn.transaction_type = transaction_type_for_category(txn.category)
                    if override[1] and not txn.property_id:
                        txn.property_id = override[1]
                    if override[2] and not txn.activity_id:
                        txn.activity_id = override[2]
                    if txn.category != read_category:
                        refile_tax_fields(
                            txn, old_category=read_category,
                            property_classification=await property_classification_of(
                                db, ctx.organization_id, txn.property_id,
                            ),
                        )

                # Dedup resolution: creates, replaces, or flags for review
                surviving = await resolve_and_link(
                    db, decision, txn, item_doc.id, ext_record.id,
                )

                if surviving:
                    for bs in build_booking_statements_from_line_items(
                        item.line_items, ctx.organization_id, item.property_id, surviving.id,
                    ):
                        existing_bs = await booking_statement_repo.find_by_res_code(
                            db, ctx.organization_id, bs.res_code,
                        )
                        if existing_bs:
                            logger.warning("Skipped duplicate booking statement %s", bs.res_code)
                            continue
                        await booking_statement_repo.create(db, bs)

        if first_item:
            doc.status = "failed"
            doc.error_message = "Could not extract any transactions from this document. The file may be empty, unreadable, or in an unsupported format."

        await _record_usage(db, ctx, file_type, extraction)
        result = UploadResult(
            created=created,
            skipped=skipped,
        )

        # Process tax documents
        tax_forms_linked = False
        for doc_data in items:
            doc_type = doc_data.get("document_type", "")
            tax_form_data = doc_data.get("tax_form_data")

            if not tax_form_data:
                tax_form_data = build_tax_form_data(doc_data)
            if not is_tax_source_document(doc_type):
                doc_type = normalize_tax_doc_type(doc_data)

            if is_tax_source_document(doc_type) and tax_form_data:
                try:
                    async with db.begin_nested():
                        await process_tax_document(
                            db,
                            organization_id=ctx.organization_id,
                            document_id=document_id,
                            extraction_id=ext_record.id,
                            document_type=doc_type,
                            tax_form_data=tax_form_data,
                        )
                    tax_forms_linked = True
                except Exception:
                    logger.warning(
                        "Failed to process tax document %s as %s",
                        document_id, doc_type, exc_info=True,
                    )

        if doc.status == "duplicate":
            # Only a document nothing cites is housekeeping. One that produced
            # transactions, corroborates an existing one, or backs a tax form
            # stays live: its file is the source for that data.
            cited = skipped < len(items) or linked_existing or tax_forms_linked
            if cited:
                doc.status = "completed"
            else:
                await document_repo.soft_delete_duplicate(db, doc)
                logger.info("Deleted duplicate upload document %s", document_id)

        for d in created:
            await document_repo.refresh(db, d)

    # Auto-recompute tax returns after extraction commits (must be outside unit_of_work
    # so the recompute's own session sees the newly committed transactions)
    try:
        await recompute_stale_unfiled_returns(ctx.organization_id)
    except Exception:
        logger.warning("Auto-recompute failed after extraction", exc_info=True)

    return result


async def recompute_stale_unfiled_returns(organization_id: uuid.UUID) -> None:
    """Recompute the org's out-of-date returns; a filed return is never touched automatically."""
    async with AsyncSessionLocal() as recompute_db:
        tax_returns = await tax_return_repo.list_by_org(recompute_db, organization_id)
        for tr in tax_returns:
            if tr.needs_recompute and tr.status != TAX_RETURN_STATUS_FILED:
                await recompute_tax_return(organization_id, tr.id)
                logger.info("Auto-recomputed tax return %s after extraction", tr.id)

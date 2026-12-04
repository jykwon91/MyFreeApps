"""
Run with: python -m app.workers.upload_processor_worker
Polls for documents with status='processing' and runs Claude extraction.
Processes one document per user concurrently across multiple users.
Self-healing: transient errors trigger exponential backoff retries.

Liveness: the poll loop touches a heartbeat file after every successful look
for work and after every document it finishes; the container healthcheck
(``app.workers.upload_processor_healthcheck``) reports unhealthy once it goes
stale. A failure to reach the database propagates and exits the process, so
``restart: unless-stopped`` restarts it.

Boot (as its own container, ``run()``) is fail loud: Sentry init, then a
guard that one extraction fits inside the heartbeat max age. SIGTERM /
SIGINT stop polling once the current drain finishes. A document still
extracting when compose's stop grace period runs out is killed mid-read and
stays ``extracting``; once that claim is stale (``document_read_state``) the
user can re-extract it — the same as for any worker crash.
"""
import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone

import sqlalchemy.exc
from platform_shared.core.audit_actor import audit_actor
from platform_shared.core.storable_exception_text import storable_exception_text
from platform_shared.extraction import RateLimitPausedError, rate_limit_pause_seconds
from platform_shared.workers.entrypoint import run_until_signalled, run_worker
from platform_shared.workers.heartbeat import clear_heartbeat, touch_heartbeat
from platform_shared.workers.wait_or_stop import wait_or_stop

from app.core.document_constants import EXTRACTION_TIMEOUT_SECONDS
from app.core.observability import init_sentry
from app.core.upload_processor_constants import (
    HEARTBEAT_PATH,
    MAX_CONCURRENT_USERS,
    MAX_RETRIES,
    POLL_INTERVAL_SECONDS,
    UPLOAD_FAILURE_MESSAGES,
    UPLOAD_SAVE_FAILED_MESSAGE,
)
from app.core.upload_processor_guard import check_heartbeat_outlasts_extraction
from app.db.session import AsyncSessionLocal, engine
from app.models.extraction.extraction_failure import ExtractionFailure
from app.repositories import document_repo, system_event_repo
from app.services.extraction.claude_retry_policy import (
    classify_extraction_failure,
    next_attempt_at,
)
from app.services.extraction.document_extraction_service import process_document
from app.services.system.cost_service import check_cost_alerts
from app.services.system.event_service import record_event

logger = logging.getLogger(__name__)

def _classify_extraction_error(exc: Exception, failure: ExtractionFailure) -> tuple[str, str]:
    """Map an extraction failure to (user_message, diagnostic_detail).

    The user message is the friendly, conversational string shown on the
    document in the UI. The diagnostic detail carries the real exception type
    and message so a failure is diagnosable from the admin health events
    (System Health -> Recent Activity) without digging through Sentry; a
    database error's message is replaced by its value-free summary.
    """
    diagnostic = f"{type(exc).__name__}: {storable_exception_text(exc)[:300]}"
    if isinstance(exc, (sqlalchemy.exc.IntegrityError, sqlalchemy.exc.DBAPIError)):
        return UPLOAD_SAVE_FAILED_MESSAGE, diagnostic
    return UPLOAD_FAILURE_MESSAGES[failure.kind], diagnostic


async def process_one_for_user(user_id: uuid.UUID) -> bool:
    """Claim and process one document for a specific user.

    Claims nothing while Anthropic is rate limiting us: the read would only
    be rate limited too and charged a retry. The poll loop comes back once
    POLL_INTERVAL_SECONDS has passed. Every audited write is recorded as made
    by ``user_id``, so it goes with their audit history if they delete their
    account.
    """
    if rate_limit_pause_seconds() > 0:
        return False
    with audit_actor(user_id):
        async with AsyncSessionLocal() as db:
            doc = await document_repo.claim_next_processing(db, user_id)
            if not doc:
                return False
            doc_id = doc.id
            org_id = doc.organization_id
            retry_count = doc.retry_count
            logger.info("Processing document %s for user %s (retry=%d)", doc_id, user_id, retry_count)

        try:
            result = await asyncio.wait_for(
                process_document(doc_id),
                timeout=EXTRACTION_TIMEOUT_SECONDS,
            )
            if result.discarded:
                logger.info("Discarded extraction of document %s (deleted or settled mid-read)", doc_id)
                return True
            logger.info("Completed document %s", doc_id)
            # Auto-resolve any previous failure events for this document
            try:
                async with AsyncSessionLocal() as resolve_db:
                    await system_event_repo.resolve_by_type(resolve_db, org_id, "extraction_failed")
                    await resolve_db.commit()
            except Exception:
                logger.exception("Failed to resolve extraction_failed events for org %s", org_id)
            try:
                msg = f"Document {doc_id} extracted successfully"
                if retry_count > 0:
                    msg = f"Document {doc_id} succeeded after {retry_count} retries"
                await record_event(
                    org_id,
                    "extraction_retried" if retry_count > 0 else "extraction_completed",
                    "info",
                    msg,
                    {"document_id": str(doc_id), "retry_count": retry_count},
                )
            except Exception:
                logger.exception("Failed to record extraction success event for document %s", doc_id)
            try:
                await check_cost_alerts(org_id)
            except Exception:
                logger.exception("Cost alert check failed for org %s", org_id)
        except RateLimitPausedError as exc:
            await _requeue_until_rate_limit_lifts(doc_id, exc)
        except Exception as exc:
            logger.exception("Failed to process document %s", doc_id)
            failure = classify_extraction_failure(exc)
            transient = failure.retryable
            error_msg, diagnostic = _classify_extraction_error(exc, failure)

            async with AsyncSessionLocal() as db:
                failed_doc = await document_repo.get_by_id_internal(db, doc_id)
                if failed_doc:
                    new_retry_count = failed_doc.retry_count + 1
                    if transient and new_retry_count < MAX_RETRIES:
                        failed_doc.retry_count = new_retry_count
                        failed_doc.next_retry_at = next_attempt_at(new_retry_count, exc, datetime.now(timezone.utc))
                        failed_doc.status = "processing"
                        failed_doc.error_message = error_msg
                        logger.info(
                            "Transient error for document %s, scheduling retry %d at %s",
                            doc_id, new_retry_count, failed_doc.next_retry_at,
                        )
                    else:
                        failed_doc.status = "failed"
                        failed_doc.error_message = error_msg
                    await db.commit()

            severity = "warning" if transient else "error"
            event_msg = f"Document {doc_id} extraction failed: {diagnostic}"
            try:
                await record_event(
                    org_id, "extraction_failed", severity, event_msg,
                    {
                        "document_id": str(doc_id),
                        "error": error_msg[:500],
                        "exception_type": type(exc).__name__,
                        "exception_detail": storable_exception_text(exc)[:500],
                        "transient": transient,
                        "retry_count": retry_count + 1,
                    },
                )
            except Exception:
                logger.exception("Failed to record extraction failure event for document %s", doc_id)
        return True


async def _requeue_until_rate_limit_lifts(doc_id: uuid.UUID, exc: RateLimitPausedError) -> None:
    """The read never reached Claude: put the document back for when the limit lifts, without a retry charged."""
    retry_at = datetime.now(timezone.utc) + timedelta(seconds=exc.retry_after_seconds)
    logger.info("Document %s not read: Anthropic rate limit in force; requeued for %s", doc_id, retry_at.isoformat())
    async with AsyncSessionLocal() as db:
        doc = await document_repo.get_by_id_internal(db, doc_id)
        if doc and doc.status == "extracting":
            doc.status = "processing"
            doc.next_retry_at = retry_at
            await db.commit()


async def drain_user(user_id: uuid.UUID) -> int:
    """Process all pending documents for one user, sequentially."""
    count = 0
    while await process_one_for_user(user_id):
        count += 1
        touch_heartbeat(HEARTBEAT_PATH)
    return count


async def drain() -> int:
    """Process documents for all users concurrently (one doc at a time per user)."""
    async with AsyncSessionLocal() as db:
        user_ids = await document_repo.get_processing_user_ids(db)
    touch_heartbeat(HEARTBEAT_PATH)

    if not user_ids:
        return 0

    semaphore = asyncio.Semaphore(MAX_CONCURRENT_USERS)

    async def bounded_drain(uid: uuid.UUID) -> int:
        async with semaphore:
            return await drain_user(uid)

    results = await asyncio.gather(*[bounded_drain(uid) for uid in user_ids])
    return sum(results)


async def poll_until_stopped(stop: asyncio.Event) -> None:
    """Drain, then poll every ``POLL_INTERVAL_SECONDS`` while idle, until ``stop`` is set."""
    logger.info(
        "Upload processor started — polling every %ds, max %d concurrent users",
        POLL_INTERVAL_SECONDS, MAX_CONCURRENT_USERS,
    )
    while not stop.is_set():
        processed = await drain()
        if not processed:
            await wait_or_stop(stop, POLL_INTERVAL_SECONDS)


async def main() -> None:
    """In-process mode (the API with ``RUN_UPLOAD_WORKER=true``): poll until cancelled."""
    await poll_until_stopped(asyncio.Event())


async def run_processor(stop: asyncio.Event) -> None:
    """Container mode: boot (fail loud), then poll until ``stop`` is set."""
    clear_heartbeat(HEARTBEAT_PATH)
    init_sentry()
    check_heartbeat_outlasts_extraction(EXTRACTION_TIMEOUT_SECONDS)
    try:
        await poll_until_stopped(stop)
    finally:
        await engine.dispose()
        logger.info("Upload processor stopped")


async def _run_until_signalled() -> None:
    await run_until_signalled(run_processor)


def run() -> None:
    run_worker(_run_until_signalled)


if __name__ == "__main__":
    run()

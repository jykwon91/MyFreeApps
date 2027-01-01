"""Resume parser worker — polling loop.

Run with:
    python -m app.workers.resume_parser_worker

Polls ``resume_upload_jobs`` for queued rows every ``POLL_INTERVAL_SECONDS``.
For each queued job:
  1. Atomically claim it (queued → processing) via UPDATE ... RETURNING.
  2. Download the resume bytes from MinIO.
  3. Extract plain text (PDF / DOCX / TXT).
  4. Call Claude with the resume extraction prompt.
  5. Map the JSON response to WorkHistory / Education / Skill rows.
  6. Merge the profile rows: work history / education matched against the
     user's existing rows (no duplicates on re-upload), skills inserted
     unless the user already has one of that name.
  7. Mark the job ``complete`` with the raw Claude response + parser version.
  8. When the merge changed what the profile embedding is built from (work
     history rows added or filled, skills added), refresh the embedding so
     Discover scores against the new profile.

On a failure that clears on its own (Claude busy, timed out or unreachable —
the shared ``ExtractionError.kind``): requeue with exponential backoff up to
``RESUME_PARSE_MAX_RETRIES``. Any other failure marks the job ``failed``. A
Claude failure is stored as our own copy, never the provider's error text.
Idempotency: the atomic UPDATE in step 1 ensures only one worker instance
processes a given job, even when multiple replicas run concurrently.

SIGTERM / SIGINT stop the loop: an idle wait ends at once, and a step in
progress finishes first. app.yaml's stop_grace_period covers one parse that
isn't rate limited; a rate-limited parse or a refinement prepare (several
Claude calls) can outlast it and is then killed mid-step; the next boot
puts it back on the queue (``interrupted_work_recovery``). Errors reach Sentry,
as in the API.

Liveness: once boot is done, a background task touches a heartbeat file every
``HEARTBEAT_INTERVAL_SECONDS``; the container healthcheck
(a shell age test declared in ``app.yaml``) reports unhealthy once it goes
stale, which means the process died or its event loop is blocked. A step can
legitimately run for minutes (Claude rate limits are waited out), so the
heartbeat is not tied to finished steps.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime

from platform_shared.core import async_storage
from platform_shared.core.audit_actor import audit_actor
from platform_shared.extraction import is_transient_failure
from platform_shared.workers.entrypoint import run_until_signalled, run_worker
from platform_shared.workers.heartbeat import clear_heartbeat
from platform_shared.workers.heartbeat_beater import keep_heartbeat_fresh
from platform_shared.workers.wait_or_stop import wait_or_stop

from app.core.ai_failure_messages import AI_RETRY_SCHEDULED_MESSAGE
from app.core.ai_quota_constants import BackgroundAiJob
from app.core.ai_quota_messages import AI_PARSING_NOT_ENABLED_MESSAGE
from app.core.job_failure_messages import RESUME_PARSE_FAILED_MESSAGE
from app.core.observability import init_sentry
from app.core.resume_parse_constants import (
    RESUME_PARSE_MAX_RETRIES,
    RESUME_PARSE_RETRY_BASE_SECONDS,
)
from app.core.resume_worker_constants import HEARTBEAT_INTERVAL_SECONDS, HEARTBEAT_PATH
from app.core.retry_backoff import next_retry_at
from app.core.storage import get_storage
from app.core.transient_errors import TRANSIENT_WORKER_ERRORS
from app.db.session import AsyncSessionLocal, engine
from app.mappers.resume_mapper import map_education, map_skills, map_work_history
from app.repositories.jobs import resume_upload_job_repo
from app.repositories.profile import skill_repository
from app.services.ai_usage import ai_access_service
from app.services.ai_usage.ai_features_not_enabled import AiFeaturesNotEnabled
from app.services.discovery import discovery_embedding_service
from app.services.extraction.ai_failure import user_failure_message
from app.services.extraction.claude_service import MAX_TEXT_CHARS, extract_resume
from app.services.jobs.parse_provenance import build_parse_provenance
from app.services.jobs.resume_text_extractor import (
    ResumeTextExtractionFailed,
    extract_text,
)
from app.services.profile import profile_service
from app.services.profile.resume_profile_merge_service import merge_parsed_profile_rows
from app.workers.interrupted_work_recovery import recover_interrupted_work
from app.workers.refinement_prepare_worker import process_one_session

logger = logging.getLogger(__name__)

POLL_INTERVAL_SECONDS = 5
PARSER_VERSION = "2026-05-04-v1"


def _failure_message(exc: Exception) -> str:
    """What the job row (and so the UI) says about a failure — never raw
    exception text, except a text-extraction failure, which is already
    written for the user ("the PDF may be image-only or scanned")."""
    if isinstance(exc, AiFeaturesNotEnabled):
        return AI_PARSING_NOT_ENABLED_MESSAGE
    if isinstance(exc, ResumeTextExtractionFailed):
        return str(exc)[:1000]
    return user_failure_message(exc, fallback=RESUME_PARSE_FAILED_MESSAGE)


async def process_one() -> bool:
    """Claim and process one queued job.

    Returns True if a job was found, False if the queue is empty. Once
    claimed, every audited write is recorded as made by the job's user.
    """
    async with AsyncSessionLocal() as db:
        job = await resume_upload_job_repo.claim_next_queued(db)
        if job is None:
            return False

        job_id: uuid.UUID = job.id
        user_id: uuid.UUID = job.user_id
        profile_id: uuid.UUID = job.profile_id
        file_path: str = job.file_path
        content_type: str = job.file_content_type or "application/octet-stream"
        claimed_at: datetime = job.started_at

    with audit_actor(user_id):
        logger.info("Processing resume job %s for user %s", job_id, user_id)

        try:
            embedding_inputs_changed = await _run_extraction(
                job_id=job_id,
                user_id=user_id,
                profile_id=profile_id,
                file_path=file_path,
                content_type=content_type,
                claimed_at=claimed_at,
            )
        except Exception as exc:
            logger.exception("Failed to process resume job %s", job_id)
            error_msg = _failure_message(exc)

            async with AsyncSessionLocal() as db:
                # Only while this worker still holds the claim, as on success:
                # a job deleted, finished or claimed again meanwhile is left alone.
                job = await resume_upload_job_repo.get_claimed_for_update(
                    db, job_id, user_id, started_at=claimed_at,
                )
                if (
                    job is not None
                    and is_transient_failure(exc, extra_transient=TRANSIENT_WORKER_ERRORS)
                    and job.retry_count < RESUME_PARSE_MAX_RETRIES
                ):
                    await resume_upload_job_repo.schedule_retry(
                        db,
                        job,
                        next_retry_at=next_retry_at(job.retry_count, RESUME_PARSE_RETRY_BASE_SECONDS),
                        error_message=AI_RETRY_SCHEDULED_MESSAGE,
                    )
                    logger.info(
                        "Resume job %s: transient failure, retry %d at %s",
                        job_id, job.retry_count, job.next_retry_at,
                    )
                elif job is not None:
                    await resume_upload_job_repo.mark_failed(db, job, error_msg)
        else:
            # Outside the try: the job is already committed as complete, so an
            # embedding error must not requeue it or mark it failed.
            if embedding_inputs_changed:
                async with AsyncSessionLocal() as db:
                    await profile_service.refresh_profile_embedding_best_effort(db, user_id)

    return True


async def _run_extraction(
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    profile_id: uuid.UUID,
    file_path: str,
    content_type: str,
    claimed_at: datetime,
) -> bool:
    """Download → extract text → call Claude → persist rows → mark complete.

    No database session is open until step 5. The job is then re-read,
    locked, and saved only if it is still ``processing`` under this
    worker's claim (``claimed_at``), so a job that changed hands or was
    deleted meanwhile gets no second merge.

    Returns True when the merge changed a profile field the discovery
    embedding is built from (work history or skills), so the caller knows
    to refresh it. Education is not part of the embedding.
    """
    # 1. Download from MinIO.
    storage = get_storage()
    file_bytes = await async_storage.download_file(storage, file_path)
    logger.debug("Downloaded %d bytes for job %s", len(file_bytes), job_id)

    # 2. Extract plain text.
    text, char_count = await extract_text(file_bytes, content_type)
    logger.debug("Extracted %d chars from job %s", char_count, job_id)

    # 3. Call Claude, only for a user allowed to use AI features: the file is
    # stored either way, the job just ends "AI parsing is not enabled yet".
    allowance = await ai_access_service.background_allowance(user_id, BackgroundAiJob.RESUME_PARSE)
    if allowance is None:
        raise AiFeaturesNotEnabled
    claude_response = await extract_resume(text, user_id, job_id, budget=allowance)
    logger.debug("Claude returned %d work_history, %d education, %d skills for job %s",
                 len(claude_response.get("work_history", [])),
                 len(claude_response.get("education", [])),
                 len(claude_response.get("skills", [])),
                 job_id)

    # 3.5 Parse-time provenance guard: check every extracted bullet +
    # the summary against the SAME truncated text the model saw. The
    # rewrite path has had this guard since it shipped; the parse path
    # that seeds all profile data did not — which is how a fabricated
    # metric can land in work_history unnoticed. Verdicts are surfaced
    # (stored on the job row + shown in the UI), never enforced: a
    # bullet with one unsourced number still carries real content.
    provenance = build_parse_provenance(
        claude_response, source_text=text[:MAX_TEXT_CHARS],
    )
    if provenance["flagged"]:
        # Counts only: the terms are the resume's own numbers and names, and this line reaches Sentry.
        logger.warning(
            "Resume parse provenance flagged %d item(s) with %d unsourced term(s) for job %s",
            len(provenance["flagged"]),
            sum(len(entry["unsourced_terms"]) for entry in provenance["flagged"]),
            job_id,
        )

    # 4. Map to ORM instances.
    work_entries = map_work_history(
        claude_response.get("work_history") or [], user_id, profile_id,
    )
    edu_entries = map_education(
        claude_response.get("education") or [], user_id, profile_id,
    )
    skill_entries = map_skills(
        claude_response.get("skills") or [], user_id, profile_id,
    )

    # 5. Persist: upsert profile rows + mark complete in one session.
    async with AsyncSessionLocal() as db:
        # Re-fetch the job locked (the claim session is already closed).
        job = await resume_upload_job_repo.get_claimed_for_update(
            db, job_id, user_id, started_at=claimed_at,
        )
        if job is None:
            logger.warning(
                "Job %s was deleted or changed while it was parsed — not saved", job_id,
            )
            return False

        # Merge work_history and education: a re-upload carries rows the
        # profile already holds, so match before inserting.
        merge_result = await merge_parsed_profile_rows(
            db, user_id, work_entries, edu_entries,
        )

        # Skills the user already has (UNIQUE(user_id, lower(name))) are skipped.
        skills_added = 0
        for skill in skill_entries:
            if await skill_repository.add_if_absent(db, skill):
                skills_added += 1

        await db.flush()

        # Mark the job complete.
        await resume_upload_job_repo.mark_complete(
            db,
            job,
            result_parsed_fields=_build_parsed_fields(claude_response, provenance=provenance),
            parser_version=PARSER_VERSION,
        )

    logger.info(
        "Job %s complete: work %d added / %d matched, edu %d added / %d matched, "
        "%d / %d skills added",
        job_id,
        merge_result.work_history_added,
        merge_result.work_history_matched,
        merge_result.education_added,
        merge_result.education_matched,
        skills_added,
        len(skill_entries),
    )
    return merge_result.work_history_changed or skills_added > 0


def _build_parsed_fields(claude_response: dict, *, provenance: dict | None = None) -> dict:
    """Build the JSONB summary stored on the job row for quick UI display."""
    return {
        "provenance": provenance,
        "summary": claude_response.get("summary"),
        "headline": claude_response.get("headline"),
        "work_history_count": len(claude_response.get("work_history") or []),
        "education_count": len(claude_response.get("education") or []),
        "skills_count": len(claude_response.get("skills") or []),
        "raw": claude_response,
    }


async def poll_until_stopped(stop: asyncio.Event) -> None:
    """Parse and prepare, then poll every ``POLL_INTERVAL_SECONDS`` while idle,
    until ``stop`` is set. A step in progress finishes first; no new step
    starts after the stop."""
    logger.info(
        "Resume worker started (parse + refinement prepare) — polling every %ds",
        POLL_INTERVAL_SECONDS,
    )
    while not stop.is_set():
        try:
            found_parse = await process_one()
        except Exception:
            logger.exception("Unexpected error in resume-parse loop")
            found_parse = False

        found_prepare = False
        try:
            # A refinement prepare makes several Claude calls; don't start one
            # once a stop has been asked for.
            if not stop.is_set():
                found_prepare = await process_one_session()
        except Exception:
            logger.exception("Unexpected error in refinement-prepare loop")

        if not (found_parse or found_prepare):
            await wait_or_stop(stop, POLL_INTERVAL_SECONDS)


async def run_resume_worker(stop: asyncio.Event) -> None:
    """Boot (fail loud), then poll with a fresh heartbeat until ``stop`` is set."""
    clear_heartbeat(HEARTBEAT_PATH)
    init_sentry()
    # Parses refresh the profile embedding, so load the model at boot: a
    # missing or corrupt model crashes the worker here (same as the
    # discovery scheduler) instead of on the first resume upload.
    discovery_embedding_service.load_model_eager()
    try:
        await recover_interrupted_work()
        async with keep_heartbeat_fresh(HEARTBEAT_PATH, interval_seconds=HEARTBEAT_INTERVAL_SECONDS):
            await poll_until_stopped(stop)
    finally:
        await engine.dispose()
        logger.info("Resume worker stopped")


async def main() -> None:
    await run_until_signalled(run_resume_worker)


def run() -> None:
    run_worker(main)


if __name__ == "__main__":
    run()

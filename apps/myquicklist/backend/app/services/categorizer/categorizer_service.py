"""Sort saved entries into lists with Claude Haiku, in the background.

Capture never waits on Claude: ``POST /entries`` saves the entry as PENDING in
Unsorted, commits, and hands it to ``spawn_categorization``; new text on an entry
does the same. The work runs as a
tracked task (``platform_shared.core.tracked_task``) that outlives the request and
that the lifespan drains on shutdown. No database connection is held during the call,
and at most ``MAX_CONCURRENT_CALLS`` attempts run at once in this process; the rest
wait, unclaimed, for a turn.

An attempt first claims the entry (a conditional update that bumps ``updated_at``), so
two runs never work the same entry. Its result is written only if ``updated_at`` is
still the claim's, so any edit, move or delete made mid-call wins. When an edit
superseded the call and the entry still waits for a sort, the finishing call gives up
its claim and starts the fresh attempt, so one entry never has two calls at once.
Any failure (Anthropic error, timeout, bad reply, low confidence) leaves the entry on
its current list (Unsorted for a new note) as FAILED with the reason in
``category_error`` and a log line that never holds the note.
``spawn_sweep`` (run when entries are listed) and the manual retry pick those up
again, so an outage never strands a note.
"""
import asyncio
import logging
import uuid
from datetime import datetime, timezone

from platform_shared.core.tracked_task import spawn_tracked
from platform_shared.extraction import (
    AnthropicFailureKind,
    ExtractionError,
    ExtractionNotConfiguredError,
    ExtractionParseError,
)

from app.core.categorizer_constants import FEW_SHOT_CORRECTIONS, MAX_CONCURRENT_CALLS, RETRY_BATCH_SIZE
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.categorizer_example import CategorizerExample
from app.core.categorizer_list_option import CategorizerListOption
from app.core.categorizer_outcome import CategorizerOutcome
from app.core.categorizer_reply_error import CategorizerReplyError
from app.core.category_status import CategoryStatus
from app.core.storable_error_code import storable_error_code
from app.db.session import unit_of_work
from app.mappers import category_correction_mapper, quick_list_mapper
from app.repositories.quick_list import (
    category_correction_repository,
    entry_repository,
    quick_list_repository,
)
from app.services.categorizer import (
    categorizer_client,
    categorizer_decision,
    categorizer_prompt,
    daily_cap_service,
)
from app.services.categorizer.categorizer_reply_parser import parse_reply

logger = logging.getLogger(__name__)

_LOG_PREFIX = "categorizer"

# Users with a sweep running in this process, so repeated list loads don't stack sweeps.
# Claims keep sweeps in different processes apart.
_SWEEPING: set[uuid.UUID] = set()

# Attempts in flight at once. Taken before the claim, so a queued entry isn't claimed
# (and its claim can't go stale) while it waits.
_CALL_SLOTS = asyncio.Semaphore(MAX_CONCURRENT_CALLS)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def spawn_categorization(user_id: uuid.UUID, entry_id: uuid.UUID) -> None:
    """Categorize a just-saved entry in the background."""
    spawn_tracked(categorize_entry(user_id, entry_id), name=f"categorize-entry-{entry_id}")


def spawn_manual_retry(user_id: uuid.UUID, entry_id: uuid.UUID) -> None:
    """Retry an entry the owner asked about, in the background (slot first, then the claim).

    Repeated taps may spawn several of these, on any worker; the claim needs the queued
    state, so only one of them claims and pays for a call.
    """
    spawn_tracked(_manual_retry(user_id, entry_id), name=f"categorize-entry-{entry_id}")


def spawn_sweep(user_id: uuid.UUID) -> None:
    """Retry, in the background, the user's entries still waiting on the categorizer."""
    if user_id in _SWEEPING:
        return
    _SWEEPING.add(user_id)
    spawn_tracked(_sweep(user_id), name=f"categorize-sweep-{user_id}")


async def _sweep(user_id: uuid.UUID) -> None:
    try:
        async with unit_of_work() as db:
            entry_ids = await entry_repository.auto_retryable_ids(
                db, user_id, now=_now(), limit=RETRY_BATCH_SIZE,
            )
        for entry_id in entry_ids:
            await categorize_entry(user_id, entry_id)
    finally:
        _SWEEPING.discard(user_id)


async def categorize_entry(user_id: uuid.UUID, entry_id: uuid.UUID) -> None:
    """Claim the entry for an automatic attempt and run it; a no-op when it isn't claimable."""
    await _claim_and_run(user_id, entry_id, manual=False)


async def _manual_retry(user_id: uuid.UUID, entry_id: uuid.UUID) -> None:
    await _claim_and_run(user_id, entry_id, manual=True)


async def _claim_and_run(user_id: uuid.UUID, entry_id: uuid.UUID, *, manual: bool) -> None:
    """Wait for a call slot, then claim and run; the claim is made only once the call can start."""
    async with _CALL_SLOTS:
        async with unit_of_work() as db:
            claimed = await entry_repository.claim_for_categorizing(
                db, user_id, entry_id, now=_now(), manual=manual,
            )
        if claimed is None:
            return
        claimed_at = claimed.category_attempted_at
        if claimed_at is None:
            raise RuntimeError("A claimed entry has no claim time")
        await _run_claimed(user_id, entry_id, claimed.updated_at, claimed_at)


async def _run_claimed(
    user_id: uuid.UUID, entry_id: uuid.UUID, claimed_version: datetime, claimed_at: datetime,
) -> None:
    async with unit_of_work() as db:
        entry = await entry_repository.get_for_user(db, user_id, entry_id)
        if entry is None:
            return
        # Charged after the claim and before the call: one unit per call made, none for
        # an entry the cap refuses, so a swept retry of a capped entry costs nothing.
        within_cap = await daily_cap_service.try_charge(db, user_id)
        note = entry.text
        attempt = entry.category_attempts
        options = [
            quick_list_mapper.to_categorizer_option(row)
            for row in await quick_list_repository.list_for_user(db, user_id)
        ]
        examples = [
            category_correction_mapper.to_example(example_entry, chosen)
            for _correction, example_entry, chosen in await category_correction_repository.recent_with_entries(
                db, user_id, FEW_SHOT_CORRECTIONS,
            )
        ]

    try:
        if within_cap:
            outcome = await _ask_claude(entry_id, attempt, note, options, examples)
        else:
            # No call was made, so the claim's attempt is given back: a day of sweeps against
            # the cap must not use up MAX_AUTO_ATTEMPTS and strand the note once the day rolls over.
            outcome = categorizer_decision.failed(CategorizerErrorCode.DAILY_CAP_REACHED.value)
        applied = await _apply(user_id, entry_id, claimed_version, outcome, refund_attempt=not within_cap)
    except Exception as exc:
        # Any crash (an unwrapped transport error, a failed result write) settles the entry as
        # failed, under the attempt cap, rather than leaving it pending to be swept forever.
        # Not the note's text: the type alone, so the log never holds it.
        logger.warning(
            "%s: call crashed, entry left on its current list: entry_id=%s error_type=%s attempt=%d",
            _LOG_PREFIX, entry_id, type(exc).__name__, attempt,
        )
        applied = await _apply(
            user_id, entry_id, claimed_version,
            categorizer_decision.failed(CategorizerErrorCode.UNKNOWN_FAILURE.value),
        )
    if applied:
        return
    logger.info("%s: result dropped, entry changed or deleted mid-call: entry_id=%s", _LOG_PREFIX, entry_id)
    async with unit_of_work() as db:
        released = await entry_repository.release_claim(db, user_id, entry_id, claimed_at=claimed_at)
    if released:
        # New text arrived mid-call: sort that instead (this call's slot is about to free).
        spawn_categorization(user_id, entry_id)


async def _apply(
    user_id: uuid.UUID,
    entry_id: uuid.UUID,
    claimed_version: datetime,
    outcome: CategorizerOutcome,
    *,
    refund_attempt: bool = False,
) -> bool:
    async with unit_of_work() as db:
        return await entry_repository.apply_categorizer_result(
            db, user_id, entry_id,
            claimed_version=claimed_version,
            values=categorizer_decision.entry_values(outcome),
            refund_attempt=refund_attempt,
        )


async def _ask_claude(
    entry_id: uuid.UUID,
    attempt: int,
    note: str,
    options: list[CategorizerListOption],
    examples: list[CategorizerExample],
) -> CategorizerOutcome:
    by_id = {option.id: option for option in options}
    system_prompt = categorizer_prompt.build_system_prompt(options, examples)
    try:
        response = await categorizer_client.request_categorization(system_prompt, note)
        reply = parse_reply(response.data, by_id.keys())
    except ExtractionNotConfiguredError:
        return _left_in_place(entry_id, attempt, CategorizerErrorCode.NOT_CONFIGURED.value)
    except ExtractionParseError as exc:
        # Not JSON, or cut off at max_tokens (error_type "max_tokens").
        error = CategorizerErrorCode.UNPARSEABLE_REPLY.value
        if exc.error_type:
            error = storable_error_code(exc.error_type)
        return _left_in_place(entry_id, attempt, error)
    except ExtractionError as exc:
        # The shared wrapper has already logged Anthropic's documented error.type;
        # this line ties it to the entry.
        return _left_in_place(
            entry_id, attempt, storable_error_code(exc.error_type), kind=exc.kind, status=exc.status,
        )
    except CategorizerReplyError as exc:
        return _left_in_place(entry_id, attempt, exc.code.value)

    outcome = categorizer_decision.decide(reply, by_id[reply.list_id])
    if outcome.status == CategoryStatus.FAILED:
        logger.info(
            "%s: left on its current list, low confidence: entry_id=%s confidence=%.2f",
            _LOG_PREFIX, entry_id, reply.confidence,
        )
    return outcome


def _left_in_place(
    entry_id: uuid.UUID,
    attempt: int,
    error: str,
    *,
    kind: AnthropicFailureKind | None = None,
    status: int | None = None,
) -> CategorizerOutcome:
    logger.warning(
        "%s: entry left on its current list: entry_id=%s error_code=%s kind=%s status=%s attempt=%d",
        _LOG_PREFIX, entry_id, error, kind, status, attempt,
    )
    return categorizer_decision.failed(error)

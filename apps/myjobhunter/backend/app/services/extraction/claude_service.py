"""Claude API client for MJH extraction tasks.

Two entry points:
- ``call_claude(system_prompt, user_content, context_type, user_id, budget, context_id)``
  — generic Claude call. Used by jd_parsing_service.parse_jd, future cover-letter
  generator, etc.
- ``extract_resume(text, user_id, job_id, budget)`` — thin wrapper around ``call_claude``
  for the resume parser worker; pins the resume system prompt and applies the
  resume-specific defaults dict-shape on the response.

Both share the same singleton Anthropic client, the shared throttle +
exponential backoff on rate limits (``platform_shared.extraction.create_with_backoff``),
and extraction_logs recording. Every caller passes a ``ClaudeRetryPolicy``
(``app.core.claude_retry_constants``): short when a user is waiting on the
request, long in a background worker. The SDK's own retries are off so they
don't stack on the backoff's.

Every call also takes a required ``budget``: the request's ``AiQuotaCharge`` or a background
job's ``BackgroundAllowance`` (``app.services.ai_usage.ai_budget``). It is checked before anything
is sent (``ai_budget_check.check_budget``), so a path that skipped its guard cannot call Claude:
leaving it out raises ``TypeError``, and a wrong one is refused at run time.
"""
from __future__ import annotations

import json
import logging
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal

import anthropic
from anthropic import Timeout
from platform_shared.core.model_output_log import describe_model_output
from platform_shared.core.storable_exception_text import storable_exception_text
from platform_shared.extraction import create_with_backoff, extraction_error_from_anthropic

from app.core.claude_cost import claude_cost_usd
from app.core.claude_retry_constants import CLAUDE_SDK_MAX_RETRIES, WORKER_CLAUDE_RETRY
from app.core.claude_retry_policy import ClaudeRetryPolicy
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.system import extraction_log_repository
from app.services.ai_usage import ai_quota_service, claude_call_tracker, real_spend_ledger
from app.services.ai_usage.ai_budget import AiBudget
from app.services.ai_usage.ai_budget_check import check_budget
from app.services.extraction.prompts.resume_prompt import RESUME_EXTRACTION_PROMPT

logger = logging.getLogger(__name__)

# Shared Anthropic async client — module-level singleton so connection pools
# are reused across calls.
_client: anthropic.AsyncAnthropic | None = None

# Model used for all extraction tasks.
_MODEL = "claude-sonnet-4-6"

# Max tokens in the response — the structured JSON reply is compact.
_MAX_TOKENS = 8192

# Maximum text characters sent to Claude. Generous for resumes / JDs (most
# are <20 k chars) but bounded to prevent runaway token costs.
# Public so the parse-time provenance guard can check extracted bullets
# against the SAME truncated text the model actually saw — checking the
# full document would misread a truncation artifact as a hallucination.
MAX_TEXT_CHARS = 50_000
_MAX_TEXT_CHARS = MAX_TEXT_CHARS


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(
            api_key=settings.anthropic_api_key,
            timeout=Timeout(120.0, connect=30.0),
            max_retries=CLAUDE_SDK_MAX_RETRIES,
        )
    return _client


async def call_claude(
    *,
    system_prompt: str,
    user_content: str,
    context_type: str,
    user_id: uuid.UUID,
    retry_policy: ClaudeRetryPolicy,
    budget: AiBudget,
    context_id: uuid.UUID | None = None,
) -> dict:
    """Call Claude with a system prompt and return the parsed JSON response.

    Args:
        system_prompt: The extraction instruction (e.g. JD_PARSING_PROMPT).
        user_content: The raw text to extract from (e.g. pasted JD text).
        context_type: Logged to extraction_logs (e.g. "jd_parse",
            "resume_parse").
        user_id: Scopes the extraction_log row.
        retry_policy: How long a 429 may be retried before it raises —
            ``REQUEST_PATH_CLAUDE_RETRY`` or ``WORKER_CLAUDE_RETRY``.
        budget: The charge or allowance that pays for this call (see the module docstring).
        context_id: Polymorphic FK for the extraction_logs row; pass the
            application/job ID when available, else None.

    Returns:
        Parsed dict from Claude's JSON response.

    Raises:
        AiBudgetRefused: ``budget`` does not cover this call; nothing was sent.
        platform_shared.extraction.ExtractionError: any Anthropic API failure
            (after the rate-limit backoff), classified by ``kind`` so callers
            decide retry-vs-final without importing the SDK.
        ValueError: when Claude returns malformed JSON after all retries.
    """
    result = await call_claude_with_meta(
        system_prompt=system_prompt,
        user_content=user_content,
        context_type=context_type,
        user_id=user_id,
        retry_policy=retry_policy,
        budget=budget,
        context_id=context_id,
    )
    return result["parsed"]


async def call_claude_with_meta(
    *,
    system_prompt: str,
    user_content: str,
    context_type: str,
    user_id: uuid.UUID,
    retry_policy: ClaudeRetryPolicy,
    budget: AiBudget,
    context_id: uuid.UUID | None = None,
    temperature: float | None = None,
) -> dict:
    """Same as ``call_claude`` but returns parsed + token + cost meta.

    ``temperature`` is sent only when given; ``None`` (the default) leaves the
    provider default in place, which is what every non-scoring caller relies
    on. Scoring passes ``SCORING_TEMPERATURE`` so verdicts repeat run to run.

    Returns a dict with keys:
        - ``parsed``: dict — the parsed JSON response.
        - ``input_tokens``: int — usage.input_tokens (0 if unavailable); excludes cache tokens,
          which ``cost_usd`` includes, so summed tokens-in and cost differ by design.
        - ``output_tokens``: int — usage.output_tokens (0 if unavailable).
        - ``cost_usd``: Decimal — computed via the same pricing used by
          ``_record_log``.

    Used by the resume-refinement service to track per-session token /
    cost totals on the session row.
    """
    check_budget(budget, user_id=user_id, context_type=context_type)
    await ai_quota_service.refuse_past_real_ceiling(budget)
    truncated = user_content[:_MAX_TEXT_CHARS]
    sampling = {} if temperature is None else {"temperature": temperature}
    claude_call_tracker.note_claude_call(context_type)
    started_at = time.monotonic()
    message: anthropic.types.Message | None = None

    try:
        try:
            message = await create_with_backoff(
                _get_client(),
                max_attempts=retry_policy.max_attempts,
                max_wait_seconds=retry_policy.max_wait_seconds,
                model=_MODEL,
                max_tokens=_MAX_TOKENS,
                system=[{
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": {"type": "ephemeral"},
                }],
                messages=[{
                    "role": "user",
                    "content": truncated,
                }],
                **sampling,
            )
        except anthropic.APIError as exc:
            raise extraction_error_from_anthropic(
                exc, log_prefix=context_type, logger=logger,
            ) from exc
        parsed = _parse_json_response(message)
    except Exception as exc:
        # The Claude failure is what the caller must route on. A usage-log
        # write failing on top of it is logged, never allowed to replace it.
        try:
            await _record_log(
                user_id=user_id,
                context_id=context_id,
                context_type=context_type,
                message=message,
                duration_ms=int((time.monotonic() - started_at) * 1000),
                status="error",
                error_message=storable_exception_text(exc)[:500],
            )
        except Exception:
            logger.exception(
                "extraction_logs write failed while recording a %s failure", context_type,
            )
        try:
            await _record_real_spend(message)
        except Exception:
            logger.exception(
                "real-spend counter write failed while recording a %s failure", context_type,
            )
        raise

    # Success: the usage-log write is load-bearing for budget enforcement,
    # so its failure propagates (see ``_record_log``). The reply is billed
    # whether or not its log row saves (the user may have been deleted while
    # Claude worked), so real spend is counted either way.
    try:
        await _record_log(
            user_id=user_id,
            context_id=context_id,
            context_type=context_type,
            message=message,
            duration_ms=int((time.monotonic() - started_at) * 1000),
            status="success",
            error_message=None,
        )
    finally:
        await _record_real_spend(message)
    input_tokens = message.usage.input_tokens if message and message.usage else 0
    output_tokens = message.usage.output_tokens if message and message.usage else 0
    cost_usd = claude_cost_usd(message.usage) if message and message.usage else Decimal(0)
    return {
        "parsed": parsed,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "cost_usd": cost_usd,
    }


async def extract_resume(
    text: str,
    user_id: uuid.UUID,
    job_id: uuid.UUID,
    *,
    budget: AiBudget,
) -> dict:
    """Call Claude to extract structured resume data from ``text``.

    Thin wrapper around ``call_claude`` that pins the resume system prompt
    and normalises the response dict to the resume schema (defaults for
    missing keys so a schema drift doesn't crash the worker).
    """
    parsed = await call_claude(
        system_prompt=RESUME_EXTRACTION_PROMPT,
        user_content=f"Resume:\n{text}",
        context_type="resume_parse",
        user_id=user_id,
        retry_policy=WORKER_CLAUDE_RETRY,
        budget=budget,
        context_id=job_id,
    )
    return {
        "work_history": parsed.get("work_history") or [],
        "education": parsed.get("education") or [],
        "skills": parsed.get("skills") or [],
        "summary": parsed.get("summary"),
        "headline": parsed.get("headline"),
    }


def _parse_json_response(message: anthropic.types.Message) -> dict:
    """Extract and parse the JSON payload from a Claude Message."""
    # Every text block joined, as the shared ExtractionService reads a reply:
    # a non-text first block (tool use, thinking) has no ``.text``.
    content = "".join(block.text for block in message.content if block.type == "text").strip()

    # Strip markdown code fences if Claude wraps the JSON.
    if "```" in content:
        for part in content.split("```")[1::2]:
            inner = part.strip()
            if inner.startswith("json"):
                inner = inner[4:].strip()
            if inner.startswith("{"):
                content = inner
                break

    try:
        return json.loads(content)
    except json.JSONDecodeError as exc:
        # Never the text itself: it carries the resume or posting the model read.
        logger.error(
            "Failed to parse Claude response as JSON: %s — %s",
            exc,
            describe_model_output(content, stop_reason=message.stop_reason),
        )
        raise ValueError(f"Claude returned invalid JSON: {exc}") from exc


async def _record_log(
    *,
    user_id: uuid.UUID,
    context_id: uuid.UUID | None,
    context_type: str,
    message: anthropic.types.Message | None,
    duration_ms: int,
    status: str,
    error_message: str | None,
) -> None:
    """Write a row to extraction_logs.

    Fails loud — no bare ``except`` swallowing. Cost-tracking writes
    are load-bearing for per-user budget enforcement (the discovery
    score worker reads ``SUM(cost_usd)`` to decide whether to keep
    spending). A silent failure here = silent budget bypass = real
    money lost. Same anti-pattern MBK removed in PR #205.
    """
    input_tokens = message.usage.input_tokens if message else None
    output_tokens = message.usage.output_tokens if message else None
    model_name = message.model if message else _MODEL

    cache_read_tokens = (message.usage.cache_read_input_tokens or 0) if message else None
    cache_write_tokens = (message.usage.cache_creation_input_tokens or 0) if message else None
    cost_usd = float(claude_cost_usd(message.usage)) if message else None

    async with AsyncSessionLocal() as db:
        await extraction_log_repository.create(
            db,
            user_id=user_id,
            context_type=context_type,
            context_id=context_id,
            model=model_name,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cache_read_tokens=cache_read_tokens,
            cache_write_tokens=cache_write_tokens,
            cost_usd=cost_usd,
            duration_ms=duration_ms,
            status=status,
            error_message=error_message,
            created_at=datetime.now(timezone.utc),
        )


async def _record_real_spend(message: anthropic.types.Message | None) -> None:
    """Count a billed reply's cost against today's real spend (``real_spend_ledger``); fails loud."""
    if message is not None:
        await real_spend_ledger.record(claude_cost_usd(message.usage))

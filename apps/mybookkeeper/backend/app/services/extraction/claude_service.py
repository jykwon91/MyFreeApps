"""MyBookkeeper extraction wrapper around platform_shared.extraction.

The generic Anthropic-call machinery (client, throttle, 429 backoff,
JSON-from-response parsing) now lives in ``platform_shared.extraction``.
This module keeps only the MyBookkeeper-domain pieces:

- ``get_extraction_prompt`` — DEFAULT_PROMPT + document-type addendum +
  property context + DB-stored per-user rules. Unchanged.
- The MBK response interpretation (year_end_statement special-case,
  ``documents``/``invoices`` unwrap) — the pre-extraction return
  contract, so every caller (document_extraction_service,
  email_extraction_service, persistence) sees the same dicts. A reply
  that is cut off, unparseable, or not an extraction object raises
  ExtractionParseError (ExtractionTruncatedError when cut off): both
  callers are queues that retry an unreadable reply and fail a cut-off
  one, so nothing is saved from a failed read. (This used to return a low-confidence "uncategorized" placeholder,
  which the email path skipped and marked done, dropping the invoice.)
  Those queue reads make one request with no SDK retries and no sleeping
  on a rate limit, each under CLAUDE_READ_TIMEOUT_SECONDS; the queues
  schedule the retries.
- ``_create_with_backoff`` — kept as a thin passthrough because
  ``app.services.tax.tax_advisor_service`` imports it for non-extraction
  Claude calls; it must keep using the same shared throttle.
- ``_ThrottleState`` / ``_throttle`` — re-exported (test_self_healing
  imports them) and ARE the shared throttle objects, so backoff state is
  process-global exactly as before.

Model is pinned to ``claude-sonnet-4-6``: changing it would alter
extraction output AND cold-start the production prompt cache (caching is
a prefix match keyed on model + system bytes).
"""
import asyncio
import logging
import uuid

import anthropic
from anthropic import Timeout
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.document_constants import (
    CLAUDE_EXTRACTION_MAX_SDK_RETRIES,
    CLAUDE_EXTRACTION_MAX_WAIT_SECONDS,
    CLAUDE_READ_TIMEOUT_SECONDS,
)
from app.db.session import AsyncSessionLocal
from app.repositories import extraction_prompt_repo
from app.services.extraction.prompts.base_prompt import DEFAULT_PROMPT
from app.services.extraction.prompts.document_type_addendums import get_addendum_for_filename
from app.services.extraction.prompts.insurance_policy_prompt import INSURANCE_POLICY_PROMPT
from app.services.extraction.prompts.mortgage_statement_prompt import (
    MORTGAGE_STATEMENT_PROMPT,
)
from app.services.extraction.prompts.utility_plan_prompt import UTILITY_PLAN_PROMPT
from app.services.system.event_service import record_event
from platform_shared.extraction import (
    DocumentTooLongError,
    ExtractionParseError,
    ExtractionResponse,
    ExtractionService,
    RateLimitEvent,
    ThrottleState as _ThrottleState,  # re-exported: test_self_healing imports this
    create_with_backoff,
    throttle as _throttle,  # re-exported: same process-global throttle as before
)

# Public + back-compat surface. _ThrottleState / _throttle are
# re-exports of the shared throttle objects, kept importable here
# because app.services.tax.tax_advisor_service and tests/test_self_healing
# import them from this module path.
__all__ = [
    "get_extraction_prompt",
    "extract_from_text",
    "extract_from_image",
    "extract_from_email",
    "run_utility_plan_extraction",
    "run_mortgage_statement_extraction",
    "run_insurance_policy_extraction",
    "_create_with_backoff",
    "_ThrottleState",
    "_throttle",
    "PROPERTY_CONTEXT_ADDENDUMS",
]

logger = logging.getLogger(__name__)

# Shared by extraction AND tax_advisor (via _create_with_backoff) — one
# client / one throttle, exactly the pre-extraction behaviour.
client = anthropic.AsyncAnthropic(
    api_key=settings.anthropic_api_key,
    timeout=Timeout(settings.claude_timeout_seconds, connect=30.0),
)

_MODEL = "claude-sonnet-4-6"

_extraction = ExtractionService(
    api_key=settings.anthropic_api_key,
    model=_MODEL,
    timeout_seconds=settings.claude_timeout_seconds,
)


PROPERTY_CONTEXT_ADDENDUMS: dict[str, str] = {
    "investment": (
        "\n\n# Property context\n"
        "This document relates to an INVESTMENT PROPERTY (rental). "
        "Expenses are deductible on Schedule E. Set tax_relevant to true for all property-related expenses."
    ),
    "primary_residence": (
        "\n\n# Property context\n"
        "This document relates to a PRIMARY RESIDENCE (owner-occupied home). "
        "Only mortgage interest and property taxes are deductible (Schedule A). "
        "Other expenses (utilities, maintenance, insurance) are personal and NOT tax-deductible. "
        "Set tax_relevant to false for non-deductible personal expenses."
    ),
    "second_home": (
        "\n\n# Property context\n"
        "This document relates to a SECOND HOME (vacation/personal use). "
        "Only mortgage interest and property taxes are deductible (Schedule A). "
        "Other expenses are personal and NOT tax-deductible. "
        "Set tax_relevant to false for non-deductible personal expenses."
    ),
}


async def get_extraction_prompt(
    user_id: uuid.UUID | None = None,
    filename: str | None = None,
    property_classification: str | None = None,
) -> tuple[str, str | None]:
    """Assemble extraction prompt: base + document-type addendum + property context + user-specific rules.

    DEFAULT_PROMPT is always the foundation. Document-type addendums provide
    focused instructions for specific form types. Property context narrows
    tax_relevant decisions. DB-stored rules are additive.

    Returns (prompt, error_tag) where error_tag is None on success or
    "user_rules_db_error" when the DB call to load user rules fails.
    """
    prompt = DEFAULT_PROMPT

    if filename:
        addendum = get_addendum_for_filename(filename)
        if addendum:
            prompt = f"{prompt}\n{addendum}"

    if property_classification:
        ctx_addendum = PROPERTY_CONTEXT_ADDENDUMS.get(property_classification.lower())
        if ctx_addendum:
            prompt = f"{prompt}{ctx_addendum}"

    if user_id:
        try:
            async with AsyncSessionLocal() as db:
                user_rules = await extraction_prompt_repo.get_active_for_user(db, user_id)
                if user_rules:
                    prompt = f"{prompt}\n\n# User-specific rules\n{user_rules.prompt_text}"
        except SQLAlchemyError as e:
            logger.warning(
                "claude prompt: failed to load user rules type=%s msg=%s — falling back to base prompt",
                type(e).__name__, str(e),
            )
            return prompt, "user_rules_db_error"

    return prompt, None


async def _record_rate_limited(evt: RateLimitEvent) -> None:
    """Record the MBK system event on each 429, saying whether this call retries it.

    Queue reads have no wait budget, so their 429 is not retried here (the
    queue schedules its own retry); the event must not claim "attempt 1/5".

    create_with_backoff already wraps this in a try/except-and-log, so a
    failing event write never breaks the backoff (prior behaviour).
    """
    if evt.will_retry:
        detail = f"attempt {evt.attempt}/{evt.max_attempts}, retrying in {evt.wait_seconds:.0f}s"
    else:
        detail = f"not retried here; Anthropic asks to wait {evt.wait_seconds:.0f}s"
    await record_event(
        None,
        "rate_limited",
        "warning",
        f"Anthropic API rate limited ({detail}, consecutive: {evt.consecutive_429s})",
        {"wait_seconds": evt.wait_seconds, "consecutive_429s": evt.consecutive_429s, "will_retry": evt.will_retry},
    )


async def _create_with_backoff(**kwargs) -> anthropic.types.Message:
    """Thin passthrough kept for app.services.tax.tax_advisor_service.

    Preserves the pre-extraction surface: same module ``client``, same
    process-global throttle, same rate-limit event recording.
    """
    return await create_with_backoff(client, on_rate_limit=_record_rate_limited, **kwargs)


def _legacy_from_response(resp: ExtractionResponse) -> dict:
    """Reproduce the pre-extraction _parse_response success mapping exactly.

    Raises AttributeError if ``resp.data`` is not a dict (e.g. the model
    returned a bare JSON list); ``_to_legacy`` turns that into
    ExtractionParseError.
    """
    parsed = resp.data
    token_fields = {
        "tokens": resp.total_tokens,
        "input_tokens": resp.input_tokens,
        "output_tokens": resp.output_tokens,
        "model_name": resp.model,
    }

    if parsed.get("document_type") == "year_end_statement":
        return {
            "data": [],
            "document_type": "year_end_statement",
            "reservations": parsed.get("reservations", []),
            **token_fields,
        }

    if "documents" in parsed:
        documents = parsed["documents"]
    elif "invoices" in parsed:
        documents = parsed["invoices"]
    else:
        documents = [parsed]
    return {"data": documents, **token_fields}


def _to_legacy(resp: ExtractionResponse) -> dict:
    try:
        return _legacy_from_response(resp)
    except (AttributeError, KeyError, TypeError) as e:
        logger.error(
            "Extraction reply was JSON but not an extraction object: type=%s model=%s output_tokens=%d",
            type(resp.data).__name__, resp.model, resp.output_tokens,
        )
        raise ExtractionParseError(
            f"Model response was a {type(resp.data).__name__}, not an extraction object",
        ) from e


def _whole_text(text: str) -> str:
    """``text``, refused when it is over the limit: a cut document would look fully read."""
    if len(text) > settings.max_text_chars:
        raise DocumentTooLongError(settings.max_text_chars)
    return text


async def extract_from_text(text: str, user_id: uuid.UUID | None = None, filename: str | None = None, property_classification: str | None = None) -> dict:
    prompt, err = await get_extraction_prompt(user_id, filename=filename, property_classification=property_classification)
    if err:
        logger.warning("extract_from_text: proceeding without user rules (error=%s user_id=%s)", err, user_id)
    resp = await asyncio.wait_for(
        _extraction.extract_text(
            prompt,
            _whole_text(text),
            on_rate_limit=_record_rate_limited,
            max_wait_seconds=CLAUDE_EXTRACTION_MAX_WAIT_SECONDS,
            max_retries=CLAUDE_EXTRACTION_MAX_SDK_RETRIES,
        ),
        timeout=CLAUDE_READ_TIMEOUT_SECONDS,
    )
    return _to_legacy(resp)


async def extract_from_image(image_bytes: bytes, media_type: str, user_id: uuid.UUID | None = None, filename: str | None = None, property_classification: str | None = None) -> dict:
    prompt, err = await get_extraction_prompt(user_id, filename=filename, property_classification=property_classification)
    if err:
        logger.warning("extract_from_image: proceeding without user rules (error=%s user_id=%s)", err, user_id)
    resp = await asyncio.wait_for(
        _extraction.extract_document(
            prompt,
            image_bytes,
            media_type,
            on_rate_limit=_record_rate_limited,
            max_wait_seconds=CLAUDE_EXTRACTION_MAX_WAIT_SECONDS,
            max_retries=CLAUDE_EXTRACTION_MAX_SDK_RETRIES,
        ),
        timeout=CLAUDE_READ_TIMEOUT_SECONDS,
    )
    return _to_legacy(resp)


async def _run_record_extraction(
    prompt: str,
    label: str,
    *,
    text: str | None,
    image_bytes: bytes | None,
    media_type: str | None,
) -> dict:
    """Read a structured record with ``prompt`` instead of DEFAULT_PROMPT.

    Shares the client, throttle and 429 backoff with transaction extraction —
    they are the same account's rate limit — but nothing else. In particular it
    does NOT append the user's stored extraction rules: those are written about
    categorizing transactions, and a rule like "always categorize Constellation
    as utilities" applied to a plan reading is noise at best.

    Returns the model's parsed JSON object. A reply that was cut off,
    unparseable, or not an object raises ExtractionParseError
    (ExtractionTruncatedError when cut off): it used to come back as ``{}``,
    an empty form that looked like a document with nothing on it.
    ``document_draft_reader`` turns it into a plain "couldn't read" answer.
    """
    if not _extraction.is_configured():
        logger.warning("%s extraction requested without an API key", label)
        return {}
    if image_bytes is not None:
        resp = await _extraction.extract_document(
            prompt,
            image_bytes,
            media_type or "application/pdf",
            on_rate_limit=_record_rate_limited,
        )
    else:
        resp = await _extraction.extract_text(
            prompt,
            _whole_text(text or ""),
            on_rate_limit=_record_rate_limited,
        )
    if not isinstance(resp.data, dict):
        logger.error(
            "%s extraction: reply was JSON but not an object: type=%s model=%s output_tokens=%d",
            label, type(resp.data).__name__, resp.model, resp.output_tokens,
        )
        raise ExtractionParseError(f"Model response was a {type(resp.data).__name__}, not an object")
    return resp.data


async def run_utility_plan_extraction(
    *,
    text: str | None = None,
    image_bytes: bytes | None = None,
    media_type: str | None = None,
    user_id: uuid.UUID | None = None,
) -> dict:
    """Read utility plan terms under UTILITY_PLAN_PROMPT."""
    return await _run_record_extraction(
        UTILITY_PLAN_PROMPT,
        "utility plan",
        text=text,
        image_bytes=image_bytes,
        media_type=media_type,
    )


async def run_mortgage_statement_extraction(
    *,
    text: str | None = None,
    image_bytes: bytes | None = None,
    media_type: str | None = None,
    user_id: uuid.UUID | None = None,
) -> dict:
    """Read mortgage loan terms under MORTGAGE_STATEMENT_PROMPT."""
    return await _run_record_extraction(
        MORTGAGE_STATEMENT_PROMPT,
        "mortgage statement",
        text=text,
        image_bytes=image_bytes,
        media_type=media_type,
    )


async def run_insurance_policy_extraction(
    *,
    text: str | None = None,
    image_bytes: bytes | None = None,
    media_type: str | None = None,
    user_id: uuid.UUID | None = None,
) -> dict:
    """Read insurance policy terms under INSURANCE_POLICY_PROMPT."""
    return await _run_record_extraction(
        INSURANCE_POLICY_PROMPT,
        "insurance policy",
        text=text,
        image_bytes=image_bytes,
        media_type=media_type,
    )


async def extract_from_email(subject: str, body: str, user_id: uuid.UUID | None = None) -> dict:
    return await extract_from_text(f"Email Subject: {subject}\n\nEmail Body:\n{body[:settings.max_email_body_chars]}", user_id=user_id)

"""The one Claude call the dish extractor makes, through the shared ``ExtractionService``.

The shared service owns the Anthropic client, the process-wide 429 throttle, JSON parsing and the
classification + logging of Anthropic's documented ``error.type``. Production refuses to boot without
``ANTHROPIC_API_KEY`` (``anthropic_required=True`` in ``app.main``).
"""
import logging

from platform_shared.extraction import ExtractionResponse, ExtractionService

from app.core.config import settings
from app.core.extraction_constants import (
    EXTRACTION_MAX_TOKENS,
    EXTRACTION_MAX_WAIT_SECONDS,
    EXTRACTION_MODEL,
    EXTRACTION_TIMEOUT_SECONDS,
)

# The SDK logs each request's options, which hold the transcript, at DEBUG. A transcript is never logged,
# so this logger stays at WARNING whatever LOG_LEVEL says.
logging.getLogger("anthropic").setLevel(logging.WARNING)

_extraction = ExtractionService(
    api_key=settings.anthropic_api_key,
    model=EXTRACTION_MODEL,
    timeout_seconds=EXTRACTION_TIMEOUT_SECONDS,
)


async def request_extraction(system_prompt: str, user_text: str) -> ExtractionResponse:
    """Ask Claude for the dishes in ``user_text``. Raises the shared ``ExtractionError`` family on failure.

    ``max_retries=0``: one call is one request; the phone's retry takes over after a failure.
    """
    return await _extraction.extract_text(
        system_prompt,
        user_text,
        max_tokens=EXTRACTION_MAX_TOKENS,
        max_wait_seconds=EXTRACTION_MAX_WAIT_SECONDS,
        max_retries=0,
    )

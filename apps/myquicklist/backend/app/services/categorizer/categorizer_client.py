"""The one Claude call the categorizer makes, through the shared ``ExtractionService``.

The shared service owns the Anthropic client, the process-wide 429 throttle, JSON
parsing and the classification + logging of Anthropic's documented ``error.type``.
Production refuses to boot without ``ANTHROPIC_API_KEY`` (``anthropic_required=True``
in ``app.main``).
"""
from platform_shared.extraction import THINKING_DISABLED, ExtractionResponse, ExtractionService

from app.core.categorizer_constants import (
    CATEGORIZER_MAX_TOKENS,
    CATEGORIZER_MAX_WAIT_SECONDS,
    CATEGORIZER_MODEL,
    CATEGORIZER_TIMEOUT_SECONDS,
    PROMPT_ENTRY_TEXT_MAX_CHARS,
)
from app.core.config import settings

_extraction = ExtractionService(
    api_key=settings.anthropic_api_key,
    model=CATEGORIZER_MODEL,
    timeout_seconds=CATEGORIZER_TIMEOUT_SECONDS,
)


async def request_categorization(system_prompt: str, note: str) -> ExtractionResponse:
    """Ask Claude where ``note`` belongs. Raises the shared ``ExtractionError`` family on failure.

    ``max_retries=0``: one call is one request; the categorizer's own retry path
    (the sweep, or a manual retry) takes over after a failure.
    """
    return await _extraction.extract_text(
        system_prompt,
        note[:PROMPT_ENTRY_TEXT_MAX_CHARS],
        max_tokens=CATEGORIZER_MAX_TOKENS,
        max_wait_seconds=CATEGORIZER_MAX_WAIT_SECONDS,
        max_retries=0,
        thinking=THINKING_DISABLED,
    )

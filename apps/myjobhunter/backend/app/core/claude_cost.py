"""Dollar cost of one Claude call from its ``usage`` block."""
from decimal import Decimal

from app.core.claude_pricing_constants import (
    CACHE_READ_USD_PER_MTOK,
    CACHE_WRITE_5M_USD_PER_MTOK,
    INPUT_USD_PER_MTOK,
    OUTPUT_USD_PER_MTOK,
    TOKENS_PER_PRICE_UNIT,
)
from app.core.claude_usage import ClaudeUsage


def claude_cost_usd(usage: ClaudeUsage) -> Decimal:
    """Input, output, cache-read and cache-creation tokens each at their own rate.

    ``usage.input_tokens`` counts only the tokens after the last cache breakpoint, so a cached
    prompt's tokens arrive in the two cache fields and are priced from them.
    """
    return (
        usage.input_tokens * INPUT_USD_PER_MTOK
        + usage.output_tokens * OUTPUT_USD_PER_MTOK
        + (usage.cache_read_input_tokens or 0) * CACHE_READ_USD_PER_MTOK
        + (usage.cache_creation_input_tokens or 0) * CACHE_WRITE_5M_USD_PER_MTOK
    ) / TOKENS_PER_PRICE_UNIT

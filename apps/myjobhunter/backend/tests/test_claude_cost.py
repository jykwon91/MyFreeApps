"""Claude cost includes cache-read and cache-creation tokens, from real SDK usage payloads."""
from decimal import Decimal

from anthropic.types import Usage

from app.core.claude_cost import claude_cost_usd


def _usage(**fields: int | None) -> Usage:
    # The shape the API returns: cache fields are present, and None when caching is off.
    return Usage.model_validate({
        "input_tokens": 0, "output_tokens": 0,
        "cache_creation_input_tokens": None, "cache_read_input_tokens": None,
        **fields,
    })


def test_uncached_call_prices_input_and_output() -> None:
    assert claude_cost_usd(_usage(input_tokens=1000, output_tokens=500)) == Decimal("0.0105")


def test_cache_read_is_priced_at_a_tenth_of_input() -> None:
    cost = claude_cost_usd(_usage(input_tokens=200, output_tokens=100, cache_read_input_tokens=10_000))
    assert cost == Decimal("0.0051")  # 0.0006 + 0.0015 + 0.003


def test_cache_creation_is_priced_at_one_and_a_quarter_input() -> None:
    cost = claude_cost_usd(_usage(input_tokens=200, output_tokens=100, cache_creation_input_tokens=10_000))
    assert cost == Decimal("0.0396")  # 0.0006 + 0.0015 + 0.0375


def test_none_cache_fields_count_as_zero() -> None:
    assert claude_cost_usd(_usage(input_tokens=10)) == Decimal("0.00003")

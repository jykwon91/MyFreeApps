"""Published per-million-token USD rates of the extraction model (``claude-sonnet-4-6``).

Cache reads bill at 0.1x the input rate; writing the 5-minute ephemeral cache (the only kind
``claude_service`` requests) bills at 1.25x. Update with ``_MODEL`` in ``claude_service``.
"""
from decimal import Decimal

TOKENS_PER_PRICE_UNIT = Decimal(1_000_000)

INPUT_USD_PER_MTOK = Decimal(3)
OUTPUT_USD_PER_MTOK = Decimal(15)
CACHE_READ_USD_PER_MTOK = Decimal("0.30")
CACHE_WRITE_5M_USD_PER_MTOK = Decimal("3.75")

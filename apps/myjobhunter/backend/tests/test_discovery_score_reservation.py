"""The $0.04 a scored posting reserves still covers what a scoring call costs with cache tokens priced.

The production figures are the cost of 545 ``job_analysis`` rows on 2026-12-21, taken before cache
tokens were priced: they count the posting, the profile and the answer, but not the cached system
prompt. Pricing it now adds a cache read (warm) or a cache write (the first call after five idle
minutes) on the prompt's own size, which this test measures from the prompt itself. Growing the
prompt or changing a rate fails here, which is the cue to re-measure from ``extraction_logs``.
"""
from decimal import Decimal
from math import ceil

from anthropic.types import Usage

from app.core.ai_quota_constants import DISCOVERY_SCORE_COST_MICRO_USD, MICRO_USD_PER_USD
from app.core.claude_cost import claude_cost_usd
from app.services.discovery.discovery_score_service import DEFAULT_SCORE_BATCH
from app.services.extraction.prompts.job_analysis_prompt import JOB_ANALYSIS_PROMPT

# Production, old formula (user content + answer only), USD per call.
MEASURED_AVERAGE = Decimal("0.0205")
MEASURED_P95 = Decimal("0.028")
MEASURED_MAXIMUM = Decimal("0.0315")
# Dense JSON-schema prose runs 3.3 to 4 characters per token; the low end overstates the tokens.
PROMPT_CHARS_PER_TOKEN = Decimal("3.3")
# The reservation may sit below the single worst cold call by this much: the hold is reconciled
# against real spend by a log line, never refused.
COLD_MAXIMUM_TOLERANCE = Decimal("1.10")

RESERVATION = Decimal(DISCOVERY_SCORE_COST_MICRO_USD) / MICRO_USD_PER_USD
PROMPT_TOKENS = ceil(Decimal(len(JOB_ANALYSIS_PROMPT)) / PROMPT_CHARS_PER_TOKEN)


def _cache_cost(*, read: int | None = None, written: int | None = None) -> Decimal:
    usage = Usage.model_validate({
        "input_tokens": 0, "output_tokens": 0,
        "cache_read_input_tokens": read, "cache_creation_input_tokens": written,
    })
    return claude_cost_usd(usage)


WARM_PREMIUM = _cache_cost(read=PROMPT_TOKENS)
COLD_PREMIUM = _cache_cost(written=PROMPT_TOKENS)


def test_a_cold_call_at_the_production_p95_fits_the_reservation() -> None:
    assert MEASURED_P95 + COLD_PREMIUM <= RESERVATION


def test_the_worst_cold_call_is_within_tolerance_of_the_reservation() -> None:
    assert MEASURED_MAXIMUM + COLD_PREMIUM <= RESERVATION * COLD_MAXIMUM_TOLERANCE


def test_a_scoring_pass_averages_well_under_the_reservation() -> None:
    # The first call of a pass writes the cache; the rest read it.
    average = MEASURED_AVERAGE + WARM_PREMIUM + (COLD_PREMIUM - WARM_PREMIUM) / DEFAULT_SCORE_BATCH
    assert average <= RESERVATION * Decimal("0.6")

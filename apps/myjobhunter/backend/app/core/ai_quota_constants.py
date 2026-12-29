"""Interactive AI daily quota: bucket names, call weights and the 429 contract.

One unit is the typical Claude cost of one ordinary request-path call: about 10k
input + 1.5k output tokens on claude-sonnet-4-6 ($3 / $15 per million)
= $0.03 + $0.0225 = ~$0.05. ``ai_estimated_cost_usd_per_unit`` defaults to that.
The global ceiling charges ``weight x unit cost`` per call up front, an ESTIMATE: a
call that fills the model's 8192-token output limit costs about $0.12 on its own, and
an unusually long input costs more, so the weights are not upper bounds. Each reply's
REAL cost is also counted (``REAL_SPEND_BUCKET``), and a reservation is refused once
real spend plus its estimate would pass the ceiling. The daily reconciliation log line
shows the drift.
"""
from enum import Enum, unique

GLOBAL_BUCKET = "mjh:ai:global"
USER_BUCKET_PREFIX = "mjh:ai:user:"
# Background discovery scoring: one bucket per user, in micro-dollars, beside the global one.
DISCOVERY_BUCKET_PREFIX = "mjh:ai:discovery:user:"
# What one scored posting reserves: $0.04. Discovery scoring sends the same JOB_ANALYSIS_PROMPT as
# an interactive analysis. Production extraction_logs on 2026-12-21 (545 job_analysis rows, 535 of
# them discovery-like) priced before cache tokens were counted: average $0.0205, p95 $0.028,
# maximum $0.0315. Cache tokens now add the cached system prompt (about 2,900 tokens): $0.0009 on a
# cache read, $0.0108 on the cache write that opens a pass after five idle minutes. So a cold call
# costs $0.0388 at the p95 and $0.0423 at the maximum, and a 20-posting pass averages $0.0219
# (one write, 19 reads). $0.04 covers the cold p95 and every warm call; only the single worst
# cold call lands about 6% over, and the hold is reconciled by a log line, never refused.
# tests/test_discovery_score_reservation.py recomputes these from the prompt and the rates.
# (The interactive ANALYZE weight of 3 units, about $0.15, is a deliberate worst case, not this
# measurement.) A flat amount, not scaled by ``ai_estimated_cost_usd_per_unit``.
DISCOVERY_SCORE_COST_MICRO_USD = 40_000
# One row per day, taken by whichever process logs that day's reconciliation first.
RECONCILED_BUCKET = "mjh:ai:reconciled"
# Today's REAL AI spend in micro-dollars: each Claude reply's token usage and each Tavily search's
# credits (real_spend_ledger).
REAL_SPEND_BUCKET = "mjh:ai:real"
# The real-spend ledger and the extraction_logs total differ only by per-reply rounding to a
# micro-dollar; a gap past this means a write was lost on one side (the reconciliation warns).
AI_RECONCILIATION_LEDGER_TOLERANCE_USD = 0.01

# The global counter holds micro-dollars so a fractional-dollar estimate stays an
# integer. The shared column is a 32-bit int, so settings keep the ceiling plus one
# largest call inside COUNTER_COLUMN_MAX (about $2,147 in total).
MICRO_USD_PER_USD = 1_000_000
COUNTER_COLUMN_MAX = 2**31 - 1

AI_USER_QUOTA_CODE = "ai_daily_limit_reached"
AI_GLOBAL_QUOTA_CODE = "ai_capacity_reached"
AI_DISABLED_CODE = "ai_disabled"
AI_NOT_ENABLED_CODE = "ai_not_enabled"


@unique
class AiCallKind(Enum):
    """A user-triggered AI action. Distinct members; the cost lives in AI_CALL_WEIGHTS."""

    TURN = "turn"
    PREPARE = "prepare"
    ANALYZE = "analyze"
    PARSE_JD = "parse_jd"
    EXTRACT_FROM_URL = "extract_from_url"
    COMPANY_RESEARCH = "company_research"
    OUTREACH_DRAFT = "outreach_draft"
    RESUME_UPLOAD = "resume_upload"


# Units charged per call, in $0.05 units. These are conservative typical costs, not caps:
#   TURN 2             one rewrite with the resume draft and prior turns in context: ~$0.10.
#   PREPARE 40         a critique plus one rewrite for each of at most 15 targets (~$2.00). One
#                      charge also covers the worker's retries (up to 5 attempts), and a retry
#                      after a Claude failure that was billed re-spends part of it.
#   ANALYZE 3          a long job description plus the whole profile: ~$0.15. A URL source whose
#                      page has no schema.org data also makes the Claude fallback call, which is
#                      charged as EXTRACT_FROM_URL on that path.
#   PARSE_JD 2         one parse of pasted text, up to the length cap: ~$0.10.
#   EXTRACT_FROM_URL 2 the Claude fallback over a fetched page's visible text: ~$0.10, charged
#                      only when it runs.
#   COMPANY_RESEARCH 6 Tavily snippets synthesised into a record: ~$0.15, plus its two advanced
#                      searches ($0.032 at 4 credits, ``tavily_pricing_constants``): $0.30 holds both.
#   OUTREACH_DRAFT 2   up to two short attempts (~$0.02 each), rounded up.
#   RESUME_UPLOAD 4    parsing a whole resume into structured data in the background: ~$0.20.
AI_CALL_WEIGHTS: dict[AiCallKind, int] = {
    AiCallKind.TURN: 2,
    AiCallKind.PREPARE: 40,
    AiCallKind.ANALYZE: 3,
    AiCallKind.PARSE_JD: 2,
    AiCallKind.EXTRACT_FROM_URL: 2,
    AiCallKind.COMPANY_RESEARCH: 6,
    AiCallKind.OUTREACH_DRAFT: 2,
    AiCallKind.RESUME_UPLOAD: 4,
}

# The extraction_logs context_type of a Tavily search, counted like a Claude call (``tavily_spend``).
TAVILY_CONTEXT_TYPE = "tavily_search"

# The extraction_logs context types a charge of each kind pays for. A Claude call of one of these
# types, made after the charge was taken, spends it; a call of another listed type (the URL
# fallback inside an analysis) belongs to its own charge. An unlisted type spends every charge.
AI_KIND_CONTEXT_TYPES: dict[AiCallKind, frozenset[str]] = {
    AiCallKind.TURN: frozenset({"resume_rewrite"}),
    AiCallKind.PREPARE: frozenset({"resume_critique", "resume_rewrite"}),
    AiCallKind.ANALYZE: frozenset({"job_analysis"}),
    AiCallKind.PARSE_JD: frozenset({"jd_parse"}),
    AiCallKind.EXTRACT_FROM_URL: frozenset({"jd_url_parse"}),
    AiCallKind.COMPANY_RESEARCH: frozenset({"company_research", TAVILY_CONTEXT_TYPE}),
    AiCallKind.OUTREACH_DRAFT: frozenset({"outreach_draft"}),
    AiCallKind.RESUME_UPLOAD: frozenset({"resume_parse"}),
}
KNOWN_CONTEXT_TYPES: frozenset[str] = frozenset().union(*AI_KIND_CONTEXT_TYPES.values())


@unique
class BackgroundAiJob(Enum):
    """A job that calls Claude outside a request, under a ``BackgroundAllowance``."""

    RESUME_PARSE = "resume_parse"
    REFINEMENT_PREPARE = "refinement_prepare"
    DISCOVERY_SCORE = "discovery_score"


# The extraction_logs context types each background job's allowance pays for.
BACKGROUND_JOB_CONTEXT_TYPES: dict[BackgroundAiJob, frozenset[str]] = {
    BackgroundAiJob.RESUME_PARSE: frozenset({"resume_parse"}),
    BackgroundAiJob.REFINEMENT_PREPARE: frozenset({"resume_critique", "resume_rewrite"}),
    BackgroundAiJob.DISCOVERY_SCORE: frozenset({"discovery_score"}),
}

# The smallest per-user cap that still lets one of every action through.
AI_MAX_CALL_WEIGHT = max(AI_CALL_WEIGHTS.values())

# extraction_logs.context_type values written by the charged actions, for the
# daily reconciliation. Discovery scoring is reserved against the same global bucket, so it counts.
AI_RECONCILED_CONTEXT_TYPES: tuple[str, ...] = (
    "resume_rewrite",
    "resume_critique",
    "job_analysis",
    "jd_parse",
    "jd_url_parse",
    "company_research",
    TAVILY_CONTEXT_TYPE,
    "outreach_draft",
    "resume_parse",
    "discovery_score",
)

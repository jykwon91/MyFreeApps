"""Interactive AI daily quota: bucket names, call weights and the 429 contract."""
from enum import Enum

GLOBAL_BUCKET = "mjh:ai:global"
USER_BUCKET_PREFIX = "mjh:ai:user:"

# The global counter holds micro-dollars so a fractional-dollar estimate stays an
# integer. The column is a 32-bit int: settings cap the ceiling at $2,000.
MICRO_USD_PER_USD = 1_000_000

AI_USER_QUOTA_CODE = "ai_daily_limit_reached"
AI_GLOBAL_QUOTA_CODE = "ai_capacity_reached"


class AiCallKind(Enum):
    """An interactive AI action and how many call units one costs a user."""

    ANALYZE = 1
    TURN = 1
    # Starting or retrying a refinement session queues a critique plus a rewrite
    # for every target: about 20x the Claude cost of one turn.
    PREPARE = 10

import uuid
from dataclasses import dataclass
from datetime import date

from app.core.ai_quota_constants import AiCallKind


@dataclass(frozen=True)
class AiQuotaCharge:
    """What one call reserved, kept so a refusal before Claude can hand it back.

    ``claude_calls_at_reserve`` is how many Claude calls the request had made when the charge
    was taken: a charge is spent, and never refunded, once the request has made another.
    """

    user_id: uuid.UUID
    kind: AiCallKind
    day: date
    user_bucket: str
    user_units: int
    global_amount: int
    claude_calls_at_reserve: int = 0

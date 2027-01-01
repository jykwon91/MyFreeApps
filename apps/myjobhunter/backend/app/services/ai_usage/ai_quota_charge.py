import uuid
from dataclasses import dataclass, field
from datetime import date

from app.core.ai_quota_constants import AiCallKind
from app.services.ai_usage.charge_refund_state import ChargeRefundState
from app.services.ai_usage.claude_call_tracker import ClaudeCallTracker


@dataclass(frozen=True)
class AiQuotaCharge:
    """What one call reserved, kept so a refusal before Claude can hand it back.

    ``tracker`` is the request's Claude call tracker and ``claude_calls_at_reserve`` how many calls
    it had recorded when the charge was taken: the charge is spent once a call that belongs to its
    kind has been made since. A charge with no tracker (taken outside a request) is never refunded.
    ``refund_state`` records a refund: a refunded charge is never refunded again and pays for no call.
    """

    user_id: uuid.UUID
    kind: AiCallKind
    day: date
    user_bucket: str
    user_units: int
    global_amount: int
    tracker: ClaudeCallTracker | None
    claude_calls_at_reserve: int
    refund_state: ChargeRefundState = field(default_factory=ChargeRefundState, compare=False)

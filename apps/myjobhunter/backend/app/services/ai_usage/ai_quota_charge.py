import uuid
from dataclasses import dataclass
from datetime import date

from app.core.ai_quota_constants import AiCallKind


@dataclass(frozen=True)
class AiQuotaCharge:
    """What one call reserved, kept so a refusal before Claude can hand it back."""

    user_id: uuid.UUID
    kind: AiCallKind
    day: date
    user_units: int
    global_amount: int

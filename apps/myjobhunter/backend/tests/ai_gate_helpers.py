"""A pre-Claude gate that lets everything through, for tests that exercise the services directly."""
import uuid

from app.core.ai_quota_constants import AiCallKind
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from tests.ai_budget_fixtures import charge_for


async def allowed() -> AiQuotaCharge:
    """A ``before_claude`` gate that lets the Claude fallback run, for tests that stub ``call_claude``."""
    return charge_for(uuid.uuid4(), AiCallKind.EXTRACT_FROM_URL)

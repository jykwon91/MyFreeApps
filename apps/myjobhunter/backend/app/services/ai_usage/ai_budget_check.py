"""The runtime backstop every Claude call runs: no budget, no call."""
import logging
import uuid

from app.core.ai_features import ai_spend_allowed
from app.core.ai_quota_constants import AI_KIND_CONTEXT_TYPES, BACKGROUND_JOB_CONTEXT_TYPES
from app.core.config import settings
from app.services.ai_usage.ai_budget import AiBudget
from app.services.ai_usage.ai_budget_refused import AiBudgetRefused
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.background_allowance import BackgroundAllowance

logger = logging.getLogger(__name__)


def _covered_context_types(budget: object) -> frozenset[str] | None:
    if isinstance(budget, AiQuotaCharge):
        return AI_KIND_CONTEXT_TYPES[budget.kind]
    if isinstance(budget, BackgroundAllowance):
        return BACKGROUND_JOB_CONTEXT_TYPES[budget.job]
    return None


def check_budget(budget: AiBudget, *, user_id: uuid.UUID, context_type: str) -> None:
    """Raise :class:`AiBudgetRefused` unless ``budget`` pays for a ``context_type`` call for ``user_id``.

    The budget must be a charge or an allowance (never ``None`` or a look-alike), taken for this
    user, not refunded, for a kind or job that makes calls of this type; and AI must not have been
    switched off.
    """
    covered = _covered_context_types(budget)
    if covered is None:
        reason = f"no budget ({type(budget).__name__})"
    elif isinstance(budget, AiQuotaCharge) and budget.refund_state.refunded:
        reason = "a charge that was refunded"
    elif budget.user_id != user_id:
        reason = "a budget taken for another user"
    elif context_type not in covered:
        reason = "a budget that does not cover this call"
    elif not ai_spend_allowed(settings):
        reason = "AI is switched off"
    else:
        return
    logger.error("Claude call refused: %s context_type=%s user_id=%s", reason, context_type, user_id)
    raise AiBudgetRefused(f"Claude call refused: {reason} (context_type={context_type})")

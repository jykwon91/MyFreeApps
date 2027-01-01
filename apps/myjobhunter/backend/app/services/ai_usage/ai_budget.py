"""What every Claude call must be handed: proof that it was charged or allowed."""
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.background_allowance import BackgroundAllowance

# A request's charge from ``ai_quota_service.reserve``, or a background job's allowance.
AiBudget = AiQuotaCharge | BackgroundAllowance

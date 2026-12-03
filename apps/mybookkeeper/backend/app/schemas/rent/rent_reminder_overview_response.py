"""Everything the Rent reminders card needs on first load."""
from __future__ import annotations

from pydantic import BaseModel

from app.core.text_signup_status import TextSignupStatus
from app.schemas.rent.rent_reminder_plan_response import RentReminderPlanResponse
from app.schemas.rent.rent_reminder_sms_status import RentReminderSmsStatus


class RentReminderOverviewResponse(BaseModel):
    plan: RentReminderPlanResponse | None = None
    sms: RentReminderSmsStatus
    # Whether the tenant record has somewhere to send each channel. The values
    # themselves are PII and are not echoed back here.
    tenant_has_email: bool
    tenant_has_phone: bool
    # Whether the newest text sign-up for the tenant's number agreed to texts
    # (``sms_consent_gate``). Only looked up when the plan's owner may send
    # texts; False otherwise, and with no usable number.
    tenant_signed_up_for_texts: bool
    # The newest answer about the tenant: one sent through their own sign-up
    # link, or one for the number on their record (``text_signup_status``).
    # Only looked up when the plan's owner may send texts; ``not_yet`` otherwise.
    text_signup: TextSignupStatus

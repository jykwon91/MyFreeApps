"""Rent-reminder plans: settings, preview and history for one tenant.

Sending lives in ``rent_reminder_dispatch_service``. All data access goes
through repositories; this module never imports SQLAlchemy.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from platform_shared.services.phone_number import to_e164

from app.core.email_addresses import distinct_email_addresses
from app.core.rent_reminder_enums import RENT_REMINDER_CHANNEL_EMAIL
from app.core.text_signup_status import TextSignupStatus
from app.db.session import unit_of_work
from app.models.rent.rent_reminder_plan import RentReminderPlan
from app.repositories.applicants import applicant_repo
from app.repositories.rent import (
    rent_reminder_plan_repo,
    rent_reminder_send_repo,
)
from app.schemas.rent.rent_reminder_overview_response import RentReminderOverviewResponse
from app.schemas.rent.rent_reminder_plan_request import RentReminderPlanRequest
from app.schemas.rent.rent_reminder_plan_response import RentReminderPlanResponse
from app.schemas.rent.rent_reminder_preview_response import RentReminderPreviewResponse
from app.schemas.rent.rent_reminder_send_response import RentReminderSendResponse
from app.schemas.rent.rent_reminder_sms_status import RentReminderSmsStatus
from app.services.rent import rent_reminder_alert_service as alerts
from app.services.rent import rent_reminder_math as math
from app.services.rent import rent_reminder_planner as planner
from app.services.rent import rent_reminder_send_state as send_state
from app.services.rent.rent_reminder_recipients import ReminderRecipients
from app.services.rent.rent_reminder_sms_permission import may_send_texts
from app.services.rent.sms_consent_gate import text_signup_status
from app.services.system import sms_service

_HISTORY_LIMIT = 50


class TenantNotFoundError(LookupError):
    """No applicant with that id in this organization."""


class PlanNotFoundError(LookupError):
    """The tenant has no reminder plan."""


class PlanAlreadyExistsError(ValueError):
    """The tenant already has a reminder plan; update it instead."""


class SmsUnavailableError(ValueError):
    """Text reminders were requested but SMS is not configured here."""


SMS_UNAVAILABLE_MESSAGE = (
    "Text reminders are not set up on this server yet. Use email for now."
)


class SmsNotAllowedError(ValueError):
    """Texts were asked for, but the plan's owner may not send them."""


SMS_NOT_ALLOWED_MESSAGE = (
    "Texts can't be sent from your account. Turn texts off for this tenant and use email."
)


def _now() -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc)


def sms_status(*, allowed: bool) -> RentReminderSmsStatus:
    return RentReminderSmsStatus(
        available=sms_service.is_configured(),
        allowed=allowed,
        from_number=sms_service.from_number(),
    )


async def _text_signup(
    db, *, owner_may_text: bool, applicant_id: uuid.UUID, contact_phone: str | None,
) -> TextSignupStatus:
    """The tenant's answer about texts (``sms_consent_gate``), the same decision the
    send makes. Never looked up for an owner who can't text."""
    if not owner_may_text:
        return "not_yet"
    return await text_signup_status(db, applicant_id=applicant_id, e164=to_e164(contact_phone))


def _texts_owner(plan: RentReminderPlan | None, user_id: uuid.UUID) -> uuid.UUID:
    """Texts go out as the plan's owner; with no plan yet, ``user_id`` becomes
    its owner on saving."""
    return plan.user_id if plan else user_id


async def require_owner_may_text(
    db, *, organization_id: uuid.UUID, user_id: uuid.UUID, applicant_id: uuid.UUID,
) -> None:
    """Refuse when texts to this tenant could not be sent, the same check the card makes.

    Raises:
        SmsNotAllowedError: the plan's owner (or ``user_id``, with no plan) may not send texts.
    """
    plan = await rent_reminder_plan_repo.get_for_applicant(
        db, organization_id=organization_id, applicant_id=applicant_id,
    )
    if not may_send_texts(_texts_owner(plan, user_id)):
        raise SmsNotAllowedError(SMS_NOT_ALLOWED_MESSAGE)


async def require_tenant(db, *, organization_id, user_id, applicant_id):
    applicant = await applicant_repo.get(
        db, applicant_id=applicant_id, organization_id=organization_id, user_id=user_id,
    )
    if applicant is None:
        raise TenantNotFoundError(str(applicant_id))
    return applicant


def _fields(payload: RentReminderPlanRequest) -> dict[str, object]:
    if payload.sms_enabled and not sms_service.is_configured():
        raise SmsUnavailableError(SMS_UNAVAILABLE_MESSAGE)
    return payload.model_dump()


def _require_texts_allowed(
    *, payload: RentReminderPlanRequest, owner_id: uuid.UUID, texts_were_on: bool,
) -> None:
    """Refuse switching texts on for an owner who may not send them.

    A plan that already has texts on keeps saving, so its other settings can
    still change; it only goes on sending email until texts are turned off.
    """
    if payload.sms_enabled and not texts_were_on and not may_send_texts(owner_id):
        raise SmsNotAllowedError(SMS_NOT_ALLOWED_MESSAGE)


async def get_overview(
    *, organization_id: uuid.UUID, user_id: uuid.UUID, applicant_id: uuid.UUID,
) -> RentReminderOverviewResponse:
    async with unit_of_work() as db:
        applicant = await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        plan = await rent_reminder_plan_repo.get_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        )
        may_text = may_send_texts(_texts_owner(plan, user_id))
        text_signup = await _text_signup(
            db,
            owner_may_text=may_text,
            applicant_id=applicant.id,
            contact_phone=applicant.contact_phone,
        )
        return RentReminderOverviewResponse(
            plan=RentReminderPlanResponse.model_validate(plan) if plan else None,
            sms=sms_status(allowed=may_text),
            tenant_has_email=bool(
                distinct_email_addresses(applicant.contact_email, applicant.alternate_contact_email),
            ),
            tenant_has_phone=bool((applicant.contact_phone or "").strip()),
            tenant_signed_up_for_texts=text_signup == "signed_up",
            text_signup=text_signup,
        )


async def create_plan(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    payload: RentReminderPlanRequest,
) -> RentReminderPlanResponse:
    fields = _fields(payload)
    async with unit_of_work() as db:
        await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        if await rent_reminder_plan_repo.get_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        ):
            raise PlanAlreadyExistsError("This tenant already has a reminder plan.")
        # Tenants are scoped to the caller, who becomes the plan's owner.
        _require_texts_allowed(payload=payload, owner_id=user_id, texts_were_on=False)
        plan = await rent_reminder_plan_repo.create(
            db,
            user_id=user_id,
            organization_id=organization_id,
            applicant_id=applicant_id,
            fields=fields,
        )
        return RentReminderPlanResponse.model_validate(plan)


async def update_plan(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    payload: RentReminderPlanRequest,
) -> RentReminderPlanResponse:
    fields = _fields(payload)
    async with unit_of_work() as db:
        await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        plan = await rent_reminder_plan_repo.get_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        )
        if plan is None:
            raise PlanNotFoundError(str(applicant_id))
        _require_texts_allowed(
            payload=payload, owner_id=plan.user_id, texts_were_on=plan.sms_enabled,
        )
        plan = await rent_reminder_plan_repo.update(db, plan=plan, fields=fields)
        return RentReminderPlanResponse.model_validate(plan)


async def delete_plan(
    *, organization_id: uuid.UUID, user_id: uuid.UUID, applicant_id: uuid.UUID,
) -> None:
    async with unit_of_work() as db:
        await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        plan = await rent_reminder_plan_repo.get_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        )
        if plan is None:
            raise PlanNotFoundError(str(applicant_id))
        await rent_reminder_plan_repo.soft_delete(db, plan=plan)


async def get_preview(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    now: _dt.datetime | None = None,
) -> RentReminderPreviewResponse | None:
    """The next reminder this plan will send, or ``None`` with no upcoming rent."""
    moment = now or _now()
    async with unit_of_work() as db:
        applicant = await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        plan = await rent_reminder_plan_repo.get_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        )
        if plan is None:
            raise PlanNotFoundError(str(applicant_id))
        today = math.local_now(planner.plan_terms(plan), moment).date()
        due = await planner.next_due_for_plan(db, plan=plan, from_date=today)
        if due is None:
            return None
        existing = await send_state.existing_rows(db, plan_id=plan.id, due_date=due.due_date)
        channels = send_state.enabled_channels(plan)
        recipients = ReminderRecipients.for_tenant(
            email=applicant.contact_email,
            alternate_email=applicant.alternate_contact_email,
            phone=applicant.contact_phone,
        )
        sender_name = await alerts.operator_name(db, plan.user_id)
        rendered = planner.render(
            plan,
            due=due,
            tenant_legal_name=applicant.legal_name,
            sender_name=sender_name,
            now=moment,
        )
        return RentReminderPreviewResponse(
            due_date=due.due_date,
            send_at=rendered.send_at,
            amount=due.amount,
            period_start=due.period.period_start,
            period_end=due.period.period_end,
            message=rendered.body,
            send_now_message=planner.render_for_send_now(
                plan,
                due=due,
                tenant_legal_name=applicant.legal_name,
                sender_name=sender_name,
                now=moment,
            ).body,
            email_to_both_addresses=(
                RENT_REMINDER_CHANNEL_EMAIL in channels and len(recipients.email_slots()) > 1
            ),
            sent_channels=send_state.sent_channels(existing),
            possibly_sent=send_state.possibly_sent(existing, recipients.targets(channels)),
        )


async def list_history(
    *, organization_id: uuid.UUID, user_id: uuid.UUID, applicant_id: uuid.UUID,
) -> list[RentReminderSendResponse]:
    async with unit_of_work() as db:
        await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        rows = await rent_reminder_send_repo.list_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
            limit=_HISTORY_LIMIT,
        )
        return [RentReminderSendResponse.model_validate(r) for r in rows]

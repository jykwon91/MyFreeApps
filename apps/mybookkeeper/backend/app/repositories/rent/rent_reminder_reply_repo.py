"""Reads of the reminder send log that match a tenant's reply to a text."""
from __future__ import annotations

import datetime as _dt

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rent_reminder_constants import ERROR_SMS_OPTED_OUT, REPLY_MATCH_FAILED_ERRORS
from app.core.rent_reminder_enums import RENT_REMINDER_REPLYABLE_STATUSES
from app.models.rent.rent_reminder_send import RentReminderSend
from app.repositories.rent.rent_reminder_reply_candidate import ReplyCandidate


async def list_reply_candidates(
    db: AsyncSession, *, recipient_phone_hash: str, since: _dt.datetime,
) -> list[ReplyCandidate]:
    """Texts to one number since ``since`` that a reply from it may answer, newest first.

    Across every account, on purpose: deciding whose reply it is needs to see
    every landlord who texted the number. A text counts once it reached Twilio,
    when it failed in a way that doesn't rule out that it arrived, or when
    Twilio blocked it after a STOP (``REPLY_MATCH_FAILED_ERRORS``). Blocked
    ones are marked, since they never reached the tenant. Only routing columns
    are read; nothing is decrypted.
    """
    result = await db.execute(
        select(
            RentReminderSend.id,
            RentReminderSend.applicant_id,
            RentReminderSend.organization_id,
            RentReminderSend.user_id,
            RentReminderSend.due_date,
            RentReminderSend.created_at,
            RentReminderSend.status,
            RentReminderSend.error_code,
        )
        .where(
            RentReminderSend.recipient_phone_hash == recipient_phone_hash,
            RentReminderSend.created_at >= since,
            or_(
                RentReminderSend.status.in_(RENT_REMINDER_REPLYABLE_STATUSES),
                and_(
                    RentReminderSend.status == "failed",
                    RentReminderSend.error_code.in_(sorted(REPLY_MATCH_FAILED_ERRORS)),
                ),
            ),
        )
        .order_by(RentReminderSend.created_at.desc(), RentReminderSend.id.desc()),
    )
    return [
        ReplyCandidate(
            send_id=row.id,
            applicant_id=row.applicant_id,
            organization_id=row.organization_id,
            user_id=row.user_id,
            due_date=row.due_date,
            created_at=row.created_at,
            blocked_by_stop=row.status == "failed" and row.error_code == ERROR_SMS_OPTED_OUT,
        )
        for row in result.all()
    ]

"""Rent reminders go to a tenant's alternate email as well.

Each address is its own send with its own row: one failing neither stops nor
repeats the other, and nothing is sent again to an address that already got it.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
from platform_shared.services.email_service import EmailSendError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rent_reminder_alert_messages import ALTERNATE_EMAIL_REMINDER_NAME
from app.models.applicants.applicant import Applicant
from app.models.rent.rent_reminder_send import RentReminderSend
from app.repositories.rent import rent_reminder_send_repo
from app.repositories.rent.rent_reminder_send_repo import ReminderAlreadyClaimedError
from app.schemas.rent.rent_reminder_possibly_sent import RentReminderPossiblySent
from app.services.rent import (
    rent_reminder_delivery_service as delivery,
    rent_reminder_dispatch_service as dispatch,
    rent_reminder_service,
)
from tests.test_rent_reminder_dispatch import (
    _SEND_NOW_AT,
    ORG,
    SATURDAY_EVENING,
    USER,
    _last_alert,
    _plan,
    _schedule,
    _send_now,
    _sends,
    _tenant,
    wired,  # noqa: F401 — pytest fixture
)

MAIN = "sonu@example.com"
SECOND = "sonu.work@example.org"
DUE = _dt.date(2026, 11, 1)


async def _two_address_tenant(
    db: AsyncSession, *, main: str | None = MAIN, second: str | None = SECOND, **plan,
) -> uuid.UUID:
    applicant_id = await _tenant(db)
    applicant = await db.get(Applicant, applicant_id)
    applicant.contact_email = main
    applicant.alternate_contact_email = second
    await db.flush()
    await _schedule(db, applicant_id)
    await _plan(db, applicant_id, **plan)
    return applicant_id


def _mailed(wired) -> list[list[str]]:  # noqa: F811
    return [call.args[0] for call in wired["email"].call_args_list]


async def _outcomes(db: AsyncSession) -> dict[tuple[str, str], str]:
    return {(row.channel, row.address_slot): row.status for row in await _sends(db)}


async def _preview(applicant_id: uuid.UUID):
    return await rent_reminder_service.get_preview(
        organization_id=ORG, user_id=USER, applicant_id=applicant_id, now=_SEND_NOW_AT,
    )


def _fails_for(address: str, error: Exception):
    async def _send(recipients: list[str], *_args: object, **_kwargs: object) -> None:
        if recipients == [address]:
            raise error
    return _send


_REFUSED = EmailSendError("bad address", kind="recipient_rejected", smtp_code=550)
_UNSURE = EmailSendError("timed out", kind="transient")


class TestScheduledSend:
    @pytest.mark.asyncio
    async def test_each_address_gets_its_own_email_once(self, db: AsyncSession, wired) -> None:  # noqa: F811
        await _two_address_tenant(db)

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 2
        assert await dispatch.run_due_reminders(SATURDAY_EVENING + _dt.timedelta(hours=1)) == 0

        assert _mailed(wired) == [[MAIN], [SECOND]]
        assert await _outcomes(db) == {("email", "primary"): "sent", ("email", "alternate"): "sent"}
        first, second = wired["email"].call_args_list
        assert first.args[1:] == second.args[1:]

    @pytest.mark.asyncio
    @pytest.mark.parametrize(("failing", "slot"), [(MAIN, "primary"), (SECOND, "alternate")])
    async def test_one_address_failing_neither_stops_nor_repeats_the_other(
        self, db: AsyncSession, wired, failing: str, slot: str,  # noqa: F811
    ) -> None:
        applicant_id = await _two_address_tenant(db)
        wired["email"].side_effect = _fails_for(failing, _REFUSED)

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 1
        for hours in (1, 2, 5):
            await dispatch.run_due_reminders(SATURDAY_EVENING + _dt.timedelta(hours=hours))
        with pytest.raises(dispatch.ReminderAlreadySentError):
            await _send_now(applicant_id)

        assert _mailed(wired) == [[MAIN], [SECOND]]
        outcomes = await _outcomes(db)
        assert outcomes.pop(("email", slot)) == "failed"
        assert list(outcomes.values()) == ["sent"]
        wired["alert"].assert_called_once()
        subject, body = _last_alert(wired)
        assert (ALTERNATE_EMAIL_REMINDER_NAME in subject) is (slot == "alternate")
        assert MAIN not in body and SECOND not in body

    @pytest.mark.asyncio
    async def test_the_same_address_twice_is_emailed_once(self, db: AsyncSession, wired) -> None:  # noqa: F811
        await _two_address_tenant(db, second=MAIN.upper())

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 1

        assert _mailed(wired) == [[MAIN]]
        assert await _outcomes(db) == {("email", "primary"): "sent"}

    @pytest.mark.asyncio
    async def test_a_tenant_with_only_an_alternate_is_emailed_there(self, db: AsyncSession, wired) -> None:  # noqa: F811
        await _two_address_tenant(db, main=None)

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 1

        assert _mailed(wired) == [[SECOND]]
        assert await _outcomes(db) == {("email", "alternate"): "sent"}

    @pytest.mark.asyncio
    async def test_a_text_goes_once_beside_both_emails(self, db: AsyncSession, wired) -> None:  # noqa: F811
        await _two_address_tenant(db, sms_enabled=True)

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 3

        wired["sms"].assert_called_once()
        assert len(_mailed(wired)) == 2

    @pytest.mark.asyncio
    async def test_a_crash_recording_one_send_doesnt_strand_the_others(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        await _two_address_tenant(db)
        real = delivery.deliver
        delivered: list[str] = []

        async def first_one_crashes(outbound):
            if outbound.address_slot == "primary":
                raise RuntimeError("database went away")
            delivered.append(outbound.address_slot)
            return await real(outbound)

        with patch.object(delivery, "deliver", first_one_crashes):
            await dispatch.run_due_reminders(SATURDAY_EVENING)

        assert delivered == ["alternate"]
        assert _mailed(wired) == [[SECOND]]


class TestClaims:
    """The scheduled run claims every send of one reminder, or none of them."""

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "error", [RuntimeError("database went away"), ReminderAlreadyClaimedError("taken")],
    )
    async def test_a_claim_that_fails_leaves_no_earlier_one_behind(
        self, db: AsyncSession, wired, error: Exception,  # noqa: F811
    ) -> None:
        await _two_address_tenant(db)
        real = rent_reminder_send_repo.claim

        async def second_claim_fails(db_: AsyncSession, **kwargs):
            if kwargs["address_slot"] == "alternate":
                raise error
            return await real(db_, **kwargs)

        @asynccontextmanager
        async def atomic():
            async with db.begin_nested():
                yield db

        with patch.object(dispatch, "unit_of_work", atomic):
            with patch.object(rent_reminder_send_repo, "claim", second_claim_fails):
                assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 0
            assert await _sends(db) == []
            assert _mailed(wired) == []

            assert await dispatch.run_due_reminders(SATURDAY_EVENING + _dt.timedelta(hours=1)) == 2

        assert _mailed(wired) == [[MAIN], [SECOND]]


class TestSendNow:
    @pytest.mark.asyncio
    async def test_sends_to_both_and_says_so_beforehand(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _two_address_tenant(db)
        assert (await _preview(applicant_id)).email_to_both_addresses is True

        results = await _send_now(applicant_id)

        assert [(r.channel, r.address_slot, r.status) for r in results] == [
            ("email", "primary", "sent"), ("email", "alternate", "sent"),
        ]
        assert (await _preview(applicant_id)).sent_channels == ["email"]

    @pytest.mark.asyncio
    @pytest.mark.parametrize("second", [None, MAIN])
    async def test_one_address_isnt_called_two(self, db: AsyncSession, wired, second: str | None) -> None:  # noqa: F811
        applicant_id = await _two_address_tenant(db, second=second)

        assert (await _preview(applicant_id)).email_to_both_addresses is False

    @pytest.mark.asyncio
    async def test_both_can_be_retried_when_neither_went_out(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _two_address_tenant(db)
        wired["email"].side_effect = _REFUSED
        await _send_now(applicant_id)

        wired["email"].side_effect = None
        results = await _send_now(applicant_id)

        assert [r.status for r in results] == ["sent", "sent"]
        assert len(await _sends(db)) == 2
        assert _mailed(wired)[2:] == [[MAIN], [SECOND]]

    @pytest.mark.asyncio
    async def test_an_unsure_address_is_named_and_needs_confirming(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _two_address_tenant(db)
        wired["email"].side_effect = [_REFUSED, _UNSURE]
        await _send_now(applicant_id)
        unsure = RentReminderPossiblySent(channel="email", address_slot="alternate", attempt=1)
        assert (await _preview(applicant_id)).possibly_sent == [unsure]

        wired["email"].side_effect = None
        with pytest.raises(dispatch.ReminderChangedError):
            await _send_now(
                applicant_id,
                confirmed_possibly_sent=[RentReminderPossiblySent(channel="email", attempt=1)],
            )
        assert wired["email"].call_count == 2

        results = await _send_now(applicant_id, confirmed_possibly_sent=[unsure])
        assert [r.status for r in results] == ["sent", "sent"]


    @pytest.mark.asyncio
    async def test_a_removed_address_in_doubt_isnt_asked_about(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _two_address_tenant(db)
        wired["email"].side_effect = [_REFUSED, _UNSURE]
        await _send_now(applicant_id)
        applicant = await db.get(Applicant, applicant_id)
        applicant.alternate_contact_email = None
        await db.flush()

        assert (await _preview(applicant_id)).possibly_sent == []
        wired["email"].side_effect = None
        results = await _send_now(applicant_id)

        assert [(r.address_slot, r.status) for r in results] == [("primary", "sent")]
        assert _mailed(wired)[2:] == [[MAIN]]


class TestSchema:
    @pytest.mark.asyncio
    async def test_a_text_has_no_alternate(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _two_address_tenant(db)
        await dispatch.run_due_reminders(SATURDAY_EVENING)
        sent = (await _sends(db))[0]
        db.add(RentReminderSend(
            id=uuid.uuid4(), organization_id=ORG, user_id=USER, applicant_id=applicant_id,
            plan_id=sent.plan_id, due_date=DUE, channel="sms", address_slot="alternate",
            status="queued", amount=sent.amount, message_body="x",
        ))

        with pytest.raises(IntegrityError):
            await db.flush()
        await db.rollback()

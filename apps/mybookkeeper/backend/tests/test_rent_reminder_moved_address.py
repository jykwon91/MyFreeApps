"""A reminder email that may have arrived is remembered by address, not by field.

The landlord can move an address between the email and the alternate email, or
replace it, between two tries. The warning follows the address, and is named
for the field the address is in now.
"""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rent_reminder_constants import PHONE_LOOKUP_HASH_LENGTH
from app.core.security import reminder_email_lookup_hash
from app.models.applicants.applicant import Applicant
from app.schemas.rent.rent_reminder_possibly_sent import RentReminderPossiblySent
from app.services.rent import rent_reminder_dispatch_service as dispatch
from tests.test_rent_reminder_alternate_email import (
    _REFUSED,
    _UNSURE,
    MAIN,
    SECOND,
    _mailed,
    _preview,
    _two_address_tenant,
)
from tests.test_rent_reminder_dispatch import (
    _SEND_NOW_AT,
    SATURDAY_EVENING,
    _send_now,
    _sends,
    wired,  # noqa: F401 — pytest fixture
)

THIRD = "sonu.new@example.net"


async def _readdress(
    db: AsyncSession, applicant_id: uuid.UUID, *, main: str | None, second: str | None,
) -> None:
    applicant = await db.get(Applicant, applicant_id)
    applicant.contact_email = main
    applicant.alternate_contact_email = second
    await db.flush()


def _email(slot: str, attempt: int = 1) -> RentReminderPossiblySent:
    return RentReminderPossiblySent(channel="email", address_slot=slot, attempt=attempt)


async def _first_try(db: AsyncSession, wired, *outcomes) -> uuid.UUID:  # noqa: F811
    """Send now once, with one outcome per address (main, then alternate)."""
    applicant_id = await _two_address_tenant(db)
    wired["email"].side_effect = list(outcomes)
    await _send_now(applicant_id)
    return applicant_id


async def _assert_asked_first(wired, applicant_id: uuid.UUID, expected: list) -> None:  # noqa: F811
    """The preview names ``expected``, and nothing goes without that confirmation."""
    assert (await _preview(applicant_id)).possibly_sent == expected
    mailed = len(_mailed(wired))
    wired["email"].side_effect = None
    with pytest.raises(dispatch.ReminderMayHaveBeenSentError):
        await _send_now(applicant_id)
    assert len(_mailed(wired)) == mailed


class TestTheWarningFollowsTheAddress:
    @pytest.mark.asyncio
    async def test_an_unsure_alternate_made_the_only_email(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _first_try(db, wired, _REFUSED, _UNSURE)
        await _readdress(db, applicant_id, main=SECOND.upper(), second=None)

        await _assert_asked_first(wired, applicant_id, [_email("primary")])

        results = await _send_now(applicant_id, confirmed_possibly_sent=[_email("primary")])
        assert [(r.address_slot, r.status) for r in results] == [("primary", "sent")]
        assert _mailed(wired)[2:] == [[SECOND.upper()]]

    @pytest.mark.asyncio
    async def test_swapped_addresses_name_the_unsure_one(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _first_try(db, wired, _UNSURE, _REFUSED)
        await _readdress(db, applicant_id, main=SECOND, second=MAIN)

        await _assert_asked_first(wired, applicant_id, [_email("alternate")])

        with pytest.raises(dispatch.ReminderChangedError):
            await _send_now(applicant_id, confirmed_possibly_sent=[_email("primary")])
        results = await _send_now(applicant_id, confirmed_possibly_sent=[_email("alternate")])
        assert [r.status for r in results] == ["sent", "sent"]

    @pytest.mark.asyncio
    async def test_a_replaced_address_isnt_asked_about(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _first_try(db, wired, _REFUSED, _UNSURE)
        await _readdress(db, applicant_id, main=MAIN, second=THIRD)

        assert (await _preview(applicant_id)).possibly_sent == []

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("main", "second", "slot"),
        [(MAIN, SECOND, "alternate"), (SECOND, None, "primary"), (SECOND, MAIN, "primary")],
        ids=["put_back", "made_the_only_email", "swapped"],
    )
    async def test_it_is_remembered_after_its_row_is_reused(
        self, db: AsyncSession, wired, main: str, second: str | None, slot: str,  # noqa: F811
    ) -> None:
        applicant_id = await _first_try(db, wired, _REFUSED, _UNSURE)
        await _readdress(db, applicant_id, main=MAIN, second=THIRD)
        wired["email"].side_effect = _REFUSED
        await _send_now(applicant_id)

        await _readdress(db, applicant_id, main=main, second=second)

        [warned] = (await _preview(applicant_id)).possibly_sent
        assert (warned.channel, warned.address_slot) == ("email", slot)
        await _assert_asked_first(wired, applicant_id, [warned])
        results = await _send_now(applicant_id, confirmed_possibly_sent=[warned])
        assert all(r.status == "sent" for r in results)

    @pytest.mark.asyncio
    async def test_a_newer_try_to_the_address_voids_an_older_confirmation(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _first_try(db, wired, _REFUSED, _UNSURE)
        await _readdress(db, applicant_id, main=SECOND, second=None)
        [shown] = (await _preview(applicant_id)).possibly_sent
        wired["email"].side_effect = _UNSURE
        await _send_now(applicant_id, confirmed_possibly_sent=[shown])

        [now_shown] = (await _preview(applicant_id)).possibly_sent
        assert now_shown.address_slot == "primary"
        assert now_shown.attempt > shown.attempt
        with pytest.raises(dispatch.ReminderChangedError):
            await _send_now(applicant_id, confirmed_possibly_sent=[shown])

    @pytest.mark.asyncio
    async def test_a_confirmed_retry_to_the_same_address_that_is_refused_settles_it(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _first_try(db, wired, _REFUSED, _UNSURE)
        wired["email"].side_effect = _REFUSED
        await _send_now(applicant_id, confirmed_possibly_sent=[_email("alternate")])

        assert (await _preview(applicant_id)).possibly_sent == []

    @pytest.mark.asyncio
    async def test_a_try_with_no_code_is_asked_about_for_every_address(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        """Sends from before the codes: whichever address it was, ask."""
        applicant_id = await _two_address_tenant(db, second=None)
        wired["email"].side_effect = _UNSURE
        await _send_now(applicant_id)
        [row] = await _sends(db)
        row.recipient_email_hash = None
        await db.flush()
        await _readdress(db, applicant_id, main=THIRD, second=SECOND)

        await _assert_asked_first(wired, applicant_id, [_email("primary"), _email("alternate")])

    @pytest.mark.asyncio
    async def test_a_try_with_no_code_is_still_asked_about_after_its_row_is_reused(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _two_address_tenant(db, second=None)
        wired["email"].side_effect = _UNSURE
        await _send_now(applicant_id)
        [row] = await _sends(db)
        row.recipient_email_hash = None
        await db.flush()
        await _readdress(db, applicant_id, main=SECOND, second=None)
        [shown] = (await _preview(applicant_id)).possibly_sent
        wired["email"].side_effect = _REFUSED
        await _send_now(applicant_id, confirmed_possibly_sent=[shown])

        await _readdress(db, applicant_id, main=MAIN, second=None)

        [warned] = (await _preview(applicant_id)).possibly_sent
        assert warned.address_slot == "primary"
        await _assert_asked_first(wired, applicant_id, [warned])
        results = await _send_now(applicant_id, confirmed_possibly_sent=[warned])
        assert [r.status for r in results] == ["sent"]
        assert _mailed(wired)[-1] == [MAIN]

    @pytest.mark.asyncio
    async def test_a_retried_text_holds_no_email_codes(self, db: AsyncSession, wired) -> None:  # noqa: F811
        applicant_id = await _two_address_tenant(db, main=None, second=None, email_enabled=False, sms_enabled=True)
        await _send_now(applicant_id)
        [row] = await _sends(db)
        row.status, row.error_code = "failed", "send_interrupted"
        await db.flush()
        [shown] = (await _preview(applicant_id)).possibly_sent

        await _send_now(applicant_id, confirmed_possibly_sent=[shown])

        [row] = await _sends(db)
        assert (row.attempt, row.recipient_email_hash, row.earlier_unsure_email_hashes) == (2, None, None)

    @pytest.mark.asyncio
    async def test_the_scheduled_run_doesnt_resend_to_a_remembered_address(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _first_try(db, wired, _REFUSED, _UNSURE)
        await _readdress(db, applicant_id, main=MAIN, second=THIRD)
        wired["email"].side_effect = _REFUSED
        await _send_now(applicant_id)
        await _readdress(db, applicant_id, main=MAIN, second=SECOND)
        for row in await _sends(db):
            row.updated_at = _SEND_NOW_AT
        await db.flush()
        mailed = len(_mailed(wired))
        wired["email"].side_effect = None

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 0
        assert len(_mailed(wired)) == mailed


class TestTheCodeStored:
    @pytest.mark.asyncio
    async def test_each_send_holds_its_addresss_code(self, db: AsyncSession, wired) -> None:  # noqa: F811
        await _two_address_tenant(db, sms_enabled=True)

        await dispatch.run_due_reminders(SATURDAY_EVENING)

        codes = {(r.channel, r.address_slot): r.recipient_email_hash for r in await _sends(db)}
        assert codes == {
            ("email", "primary"): reminder_email_lookup_hash(MAIN),
            ("email", "alternate"): reminder_email_lookup_hash(SECOND),
            ("sms", "primary"): None,
        }

    def test_it_ignores_case_and_spaces_and_holds_no_address(self) -> None:
        code = reminder_email_lookup_hash(MAIN)

        assert reminder_email_lookup_hash(f"  {MAIN.upper()} ") == code
        assert reminder_email_lookup_hash(SECOND) != code
        assert len(code) == PHONE_LOOKUP_HASH_LENGTH and "sonu" not in code

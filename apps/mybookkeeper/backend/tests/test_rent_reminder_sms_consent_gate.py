"""A rent reminder text goes out only when the tenant agreed to texts, and the
card says what the send will do.

Runs the real sign-up check (``sms_consent_gate``) against the in-memory
database, on rows built by the sign-up page's own mapper. The send tests reuse
``test_rent_reminder_dispatch``'s world (``wired``) with its default "signed
up" stub swapped back for the real check.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.applicants.applicant import Applicant
from app.core.security import phone_lookup_hash
from app.core.sms_consent_constants import SMS_CONSENT_VERSION
from app.mappers.sms_consent_mapper import (
    to_linked_sms_consent,
    to_sms_consent,
    to_text_reply_consent,
)
from app.schemas.rent.sms_signup_link_request import SmsSignupLinkRequest
from app.schemas.rent.sms_signup_request import SmsSignupRequest
from app.services.rent import rent_reminder_dispatch_service as dispatch
from app.services.applicants import applicant_contact_service
from app.services.rent import rent_reminder_service, rent_reminder_text_recipient, sms_consent_gate
from tests.test_rent_reminder_dispatch import (  # noqa: F401 — ``wired`` is a fixture
    ORG,
    SATURDAY_EVENING,
    USER,
    _last_alert,
    _plan,
    _schedule,
    _send_now,
    _sends,
    _tenant,
    wired,
)

# The tenant record from ``_tenant`` holds "(713) 555-0100".
TENANT_E164 = "+17135550100"
_SIGNED_UP_AT = _dt.datetime(2026, 10, 1, 12, 0, tzinfo=_dt.timezone.utc)
_SIGNUP_URL = "https://mybookkeeper.example/sms-signup"


@pytest.fixture(autouse=True)
def _gate_on_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db

    with (
        patch.object(sms_consent_gate, "AsyncSessionLocal", _session),
        patch.object(settings, "frontend_url", "https://mybookkeeper.example/"),
    ):
        yield


@pytest.fixture()
def real_gate(wired) -> Iterator[None]:  # noqa: F811 — the fixture imported above
    """``wired``, with the real sign-up check instead of its "signed up" stub."""
    with patch.object(
        rent_reminder_text_recipient, "tenant_may_get_texts", sms_consent_gate.tenant_may_get_texts,
    ):
        yield


# A tenant with the number on file who never used a sign-up link.
_NO_LINK_TENANT = uuid.UUID("66666666-6666-4666-8666-666666666666")


async def _texts_go() -> bool:
    return await sms_consent_gate.tenant_may_get_texts(applicant_id=_NO_LINK_TENANT, e164=TENANT_E164)


async def _answer(db: AsyncSession, typed_phone: str, *, consent: bool, minutes: int = 0) -> None:
    """One sign-up, ``minutes`` after the first, as the page stores it."""
    consent_row = to_sms_consent(
        SmsSignupRequest(
            full_name="Sonu Patel",
            mobile_phone=typed_phone,
            consent=consent,
            consent_version=SMS_CONSENT_VERSION,
        ),
        client_ip=None,
        user_agent=None,
    )
    consent_row.created_at = _SIGNED_UP_AT + _dt.timedelta(minutes=minutes)
    db.add(consent_row)
    await db.flush()


async def _linked_answer(
    db: AsyncSession, applicant_id, typed_phone: str, *, consent: bool, minutes: int = 0,
) -> None:
    """One answer through the tenant's own sign-up link, ``minutes`` after the first."""
    consent_row = to_linked_sms_consent(
        SmsSignupLinkRequest(
            mobile_phone=typed_phone, consent=consent, consent_version=SMS_CONSENT_VERSION,
        ),
        applicant_id=applicant_id,
        client_ip=None,
        user_agent=None,
    )
    consent_row.created_at = _SIGNED_UP_AT + _dt.timedelta(minutes=minutes)
    db.add(consent_row)
    await db.flush()


class TestNewestAnswerDecides:
    @pytest.mark.asyncio
    async def test_no_sign_up_means_no_texts(self, db: AsyncSession) -> None:
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_yes(self, db: AsyncSession) -> None:
        await _answer(db, "713-555-0100", consent=True)
        assert await _texts_go() is True

    @pytest.mark.asyncio
    async def test_no(self, db: AsyncSession) -> None:
        await _answer(db, "713-555-0100", consent=False)
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_yes_then_no(self, db: AsyncSession) -> None:
        await _answer(db, "713-555-0100", consent=True)
        await _answer(db, "713-555-0100", consent=False, minutes=5)
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_no_then_yes(self, db: AsyncSession) -> None:
        await _answer(db, "713-555-0100", consent=False)
        await _answer(db, "713-555-0100", consent=True, minutes=5)
        assert await _texts_go() is True

    @pytest.mark.asyncio
    async def test_order_is_by_time_not_by_insertion(self, db: AsyncSession) -> None:
        """A later "no" stored first (clock order, not row order) still wins."""
        await _answer(db, "713-555-0100", consent=False, minutes=5)
        await _answer(db, "713-555-0100", consent=True)
        assert await _texts_go() is False

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "typed", ["(713) 555-0100", "713.555.0100", "+1 713 555 0100", "1-713-555-0100", " 7135550100 "],
    )
    async def test_the_same_number_typed_differently_matches(self, db: AsyncSession, typed: str) -> None:
        await _answer(db, typed, consent=True)
        assert await _texts_go() is True

    @pytest.mark.asyncio
    async def test_another_numbers_yes_doesnt_count(self, db: AsyncSession) -> None:
        await _answer(db, "713-555-0199", consent=True)
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_another_numbers_no_doesnt_undo_this_ones_yes(self, db: AsyncSession) -> None:
        await _answer(db, "713-555-0100", consent=True)
        await _answer(db, "713-555-0199", consent=False, minutes=5)
        assert await _texts_go() is True

    def test_the_mapper_stores_the_numbers_lookup_code(self) -> None:
        row = to_sms_consent(
            SmsSignupRequest(
                full_name="Sonu", mobile_phone="(713) 555-0100", consent=True,
                consent_version=SMS_CONSENT_VERSION,
            ),
            client_ip=None,
            user_agent=None,
        )
        assert row.phone_hash == phone_lookup_hash(TENANT_E164)


class TestScheduledSend:
    @pytest.mark.asyncio
    async def test_no_sign_up_holds_the_text_and_the_email_still_goes(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 1

        wired["sms"].assert_not_called()
        wired["email"].assert_called_once()
        rows = {row.channel: row for row in await _sends(db)}
        assert (rows["email"].status, rows["sms"].status, rows["sms"].error_code) == (
            "sent", "failed", "sms_no_consent",
        )

    @pytest.mark.asyncio
    async def test_the_alert_says_the_tenant_hasnt_signed_up_and_where(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)

        await dispatch.run_due_reminders(SATURDAY_EVENING)

        subject, body = _last_alert(wired)
        assert subject == "Sonu's rent text didn't go out"
        assert body.startswith(
            "Sonu's rent text didn't go out. The tenant's number hasn't agreed to texts on "
            "MyBookkeeper's text sign-up page, so the text wasn't sent. "
            f"Send them {_SIGNUP_URL} and ask them to sign up with the number on their "
            "record and tick the box. If nothing else went out",
        )

    @pytest.mark.asyncio
    async def test_a_yes_lets_the_text_go(self, db: AsyncSession, wired, real_gate) -> None:  # noqa: F811
        await _answer(db, "713-555-0100", consent=True)
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)

        assert await dispatch.run_due_reminders(SATURDAY_EVENING) == 2

        wired["sms"].assert_called_once()
        assert wired["sms"].call_args.args[0] == TENANT_E164

    @pytest.mark.asyncio
    async def test_a_no_after_the_plan_was_set_up_stops_the_next_text(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        """Checked as the text goes out, not when the reminder was planned."""
        await _answer(db, "713-555-0100", consent=True)
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)
        await _answer(db, "(713) 555-0100", consent=False, minutes=5)

        await dispatch.run_due_reminders(SATURDAY_EVENING)

        wired["sms"].assert_not_called()
        rows = {row.channel: row for row in await _sends(db)}
        assert rows["sms"].error_code == "sms_no_consent"


class TestSendNow:
    @pytest.mark.asyncio
    async def test_no_sign_up_holds_the_text_and_the_email_still_goes(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)

        results = {row.channel: row for row in await _send_now(applicant_id)}

        wired["sms"].assert_not_called()
        wired["email"].assert_called_once()
        assert (results["email"].status, results["sms"].status, results["sms"].error_code) == (
            "sent", "failed", "sms_no_consent",
        )

    @pytest.mark.asyncio
    async def test_a_no_sent_after_the_preview_still_stops_it(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        await _answer(db, "713-555-0100", consent=True)
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)
        overview = await rent_reminder_service.get_overview(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
        )
        assert overview.tenant_signed_up_for_texts is True
        await _answer(db, "713-555-0100", consent=False, minutes=5)

        results = {row.channel: row for row in await _send_now(applicant_id)}

        wired["sms"].assert_not_called()
        assert results["sms"].error_code == "sms_no_consent"

    @pytest.mark.asyncio
    async def test_a_yes_lets_the_text_go(self, db: AsyncSession, wired, real_gate) -> None:  # noqa: F811
        await _answer(db, "713-555-0100", consent=True)
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)

        results = {row.channel: row for row in await _send_now(applicant_id)}

        wired["sms"].assert_called_once()
        assert results["sms"].status == "sent_to_provider"


class TestOverview:
    @pytest.mark.asyncio
    async def test_says_whether_the_tenant_signed_up_and_where_to_sign_up(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)

        before = await rent_reminder_service.get_overview(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
        )
        await _answer(db, "713-555-0100", consent=True)
        after = await rent_reminder_service.get_overview(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
        )

        assert (before.tenant_signed_up_for_texts, after.tenant_signed_up_for_texts) == (False, True)
        assert after.sms.signup_url == _SIGNUP_URL

    @pytest.mark.asyncio
    async def test_isnt_looked_up_for_an_owner_who_may_not_text(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        wired["may_text"].return_value = False

        with patch.object(rent_reminder_service, "text_signup_status", AsyncMock()) as status:
            overview = await rent_reminder_service.get_overview(
                organization_id=ORG, user_id=USER, applicant_id=applicant_id,
            )

        assert overview.tenant_signed_up_for_texts is False
        assert overview.text_signup == "not_yet"
        status.assert_not_awaited()

    async def _status(self, applicant_id) -> str:
        overview = await rent_reminder_service.get_overview(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
        )
        return overview.text_signup

    @pytest.mark.asyncio
    async def test_text_signup_follows_the_newest_answer_for_the_number_on_file(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        assert await self._status(applicant_id) == "not_yet"

        await _answer(db, "713-555-0100", consent=True)
        assert await self._status(applicant_id) == "signed_up"

        db.add(to_text_reply_consent(e164=TENANT_E164, consented=False, message_sid="SM" + "d" * 32))
        await db.flush()
        assert await self._status(applicant_id) == "declined"

    @pytest.mark.asyncio
    async def test_a_link_answer_from_another_number_never_says_signed_up(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        """Texts go to the number on file, so a yes for another number (saved
        without the record changing) isn't a sign-up; a no still says no."""
        applicant_id = await _tenant(db)

        await _linked_answer(db, applicant_id, "(281) 555-0100", consent=False)
        assert await self._status(applicant_id) == "declined"

        await _linked_answer(db, applicant_id, "(281) 555-0100", consent=True, minutes=1)
        assert await self._status(applicant_id) == "not_yet"

    @pytest.mark.asyncio
    async def test_text_signup_ignores_another_tenant_s_link(
        self, db: AsyncSession, wired,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        other_tenant = await _tenant(db)

        await _linked_answer(db, other_tenant, "(281) 555-0100", consent=True)

        assert await self._status(applicant_id) == "not_yet"


async def _stop(db: AsyncSession, *, minutes: int) -> None:
    """The number on file texts STOP, ``minutes`` after the first answer."""
    row = to_text_reply_consent(e164=TENANT_E164, consented=False, message_sid="SM" + "e" * 32)
    row.created_at = _SIGNED_UP_AT + _dt.timedelta(minutes=minutes)
    db.add(row)
    await db.flush()


async def _landlord_changes_number(db: AsyncSession, applicant_id, phone: str) -> None:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db

    with (
        patch.object(applicant_contact_service, "unit_of_work", _session),
        patch.object(applicant_contact_service.applicant_service, "get_applicant", new=AsyncMock()),
    ):
        await applicant_contact_service.update_contact_phone(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id, contact_phone=phone,
        )
    applicant = await db.get(Applicant, applicant_id)
    assert applicant is not None and applicant.contact_phone == phone


class TestTheCardSaysWhatTheSendDoes:
    """One decision answers both, so "Signed up" means a text goes and
    "Declined" means none does."""

    async def _card_then_send(self, db: AsyncSession, applicant_id) -> tuple[str, bool]:
        overview = await rent_reminder_service.get_overview(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
        )
        assert overview.tenant_signed_up_for_texts is (overview.text_signup == "signed_up")
        await _schedule(db, applicant_id)
        await _plan(db, applicant_id, sms_enabled=True)
        results = {row.channel: row for row in await _send_now(applicant_id)}
        return overview.text_signup, results["sms"].status == "sent_to_provider"

    @pytest.mark.asyncio
    async def test_a_yes_for_the_number_on_file(self, db: AsyncSession, wired, real_gate) -> None:  # noqa: F811
        applicant_id = await _tenant(db)
        await _answer(db, "713-555-0100", consent=True)

        assert await self._card_then_send(db, applicant_id) == ("signed_up", True)

    @pytest.mark.asyncio
    async def test_a_later_no_through_the_link_from_another_number(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _answer(db, "713-555-0100", consent=True)
        await _linked_answer(db, applicant_id, "(281) 555-0100", consent=False, minutes=5)

        assert await self._card_then_send(db, applicant_id) == ("declined", False)

    @pytest.mark.asyncio
    async def test_a_no_through_the_link_before_the_number_said_yes(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _linked_answer(db, applicant_id, "(281) 555-0100", consent=False)
        await _answer(db, "713-555-0100", consent=True, minutes=5)

        assert await self._card_then_send(db, applicant_id) == ("signed_up", True)

    @pytest.mark.asyncio
    async def test_another_tenant_s_link_no_changes_nothing(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        other_tenant = await _tenant(db)
        await _answer(db, "713-555-0100", consent=True)
        await _linked_answer(db, other_tenant, "(281) 555-0100", consent=False, minutes=5)

        assert await self._card_then_send(db, applicant_id) == ("signed_up", True)

    @pytest.mark.asyncio
    async def test_stop(self, db: AsyncSession, wired, real_gate) -> None:  # noqa: F811
        applicant_id = await _tenant(db)
        await _answer(db, "713-555-0100", consent=True)
        await _stop(db, minutes=5)

        assert await self._card_then_send(db, applicant_id) == ("declined", False)

    @pytest.mark.asyncio
    async def test_a_link_yes_for_another_number_that_didnt_reach_the_record(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _linked_answer(db, applicant_id, "(281) 555-0100", consent=True)

        assert await self._card_then_send(db, applicant_id) == ("not_yet", False)

    @pytest.mark.asyncio
    async def test_the_landlord_changes_to_a_number_that_never_answered(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _answer(db, "713-555-0100", consent=True)

        await _landlord_changes_number(db, applicant_id, "+12815550100")

        assert await self._card_then_send(db, applicant_id) == ("not_yet", False)

    @pytest.mark.asyncio
    async def test_the_landlord_changes_to_a_number_that_signed_up(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        applicant_id = await _tenant(db)
        await _answer(db, "281-555-0100", consent=True)

        await _landlord_changes_number(db, applicant_id, "+12815550100")

        assert await self._card_then_send(db, applicant_id) == ("signed_up", True)

    @pytest.mark.asyncio
    async def test_the_landlord_changes_the_number_after_a_link_no(
        self, db: AsyncSession, wired, real_gate,  # noqa: F811
    ) -> None:
        """The tenant said no through their link; a number that agreed before
        that doesn't override it."""
        applicant_id = await _tenant(db)
        await _answer(db, "281-555-0100", consent=True)
        await _linked_answer(db, applicant_id, "(713) 555-0100", consent=False, minutes=5)

        await _landlord_changes_number(db, applicant_id, "+12815550100")

        assert await self._card_then_send(db, applicant_id) == ("declined", False)

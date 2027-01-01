"""STOP, START and HELP texted to the reminder number.

Runs the real service against the in-memory database, with ``unit_of_work``
patched to yield the test session, and checks the number's answer through the
real reminder gate (``sms_consent_gate``). Sign-ups are built by the sign-up
page's own mapper, so a web form row here is exactly what the page stores.
"""
from __future__ import annotations

import logging
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import ExitStack, asynccontextmanager
from unittest.mock import patch

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import phone_lookup_hash
from app.core.sms_consent_constants import SMS_CONSENT_VERSION
from app.mappers.sms_consent_mapper import to_sms_consent, to_text_reply_consent
from app.models.rent.sms_consent import SmsConsent
from app.repositories.rent import sms_consent_repo
from app.schemas.rent.sms_signup_request import SmsSignupRequest
from app.services.rent import sms_consent_gate, sms_keyword_service

TENANT = "+17135550100"
# A tenant with that number on file who never used a sign-up link.
_TENANT_ID = uuid.UUID("55555555-5555-4555-8555-555555555555")


async def _texts_go() -> bool:
    return await sms_consent_gate.tenant_may_get_texts(applicant_id=_TENANT_ID, e164=TENANT)
OUR_NUMBER = "+18885550100"
ACCOUNT_SID = "AC" + "f" * 32
SID_1 = "SM" + "1" * 32
SID_2 = "SM" + "2" * 32
HELP_REPLY = (
    "MyBookkeeper: rent reminders for your landlord, 1-5 msgs/mo. Msg&data rates may apply. "
    "Reply STOP to opt out. Help: mybookkeeper.example/about"
)


@pytest.fixture(autouse=True)
def wired(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db

    with ExitStack() as stack:
        stack.enter_context(patch.object(sms_keyword_service, "unit_of_work", _session))
        stack.enter_context(patch.object(sms_consent_gate, "AsyncSessionLocal", _session))
        for name, value in (
            ("sms_backend", "twilio"),
            ("twilio_account_sid", ACCOUNT_SID),
            ("twilio_auth_token", "test-twilio-auth-token-0123456789"),
            ("twilio_from_number", OUR_NUMBER),
            ("frontend_url", "https://mybookkeeper.example/"),
        ):
            stack.enter_context(patch.object(settings, name, value))
        yield


@pytest.fixture()
def no_database() -> Iterator[None]:
    with patch.object(
        sms_keyword_service, "unit_of_work", side_effect=AssertionError("must not touch the database"),
    ):
        yield


def _params(body: str, *, sid: str | None = SID_1, **overrides: str) -> dict[str, str]:
    params = {
        "AccountSid": ACCOUNT_SID,
        "From": TENANT,
        "To": OUR_NUMBER,
        "Body": body,
        "NumMedia": "0",
    }
    if sid is not None:
        params["MessageSid"] = sid
    params.update(overrides)
    return params


async def _sign_up(db: AsyncSession, *, consent: bool, phone: str = "(713) 555-0100") -> None:
    db.add(to_sms_consent(
        SmsSignupRequest(
            full_name="Alex Sample", mobile_phone=phone, consent=consent,
            consent_version=SMS_CONSENT_VERSION,
        ),
        client_ip=None,
        user_agent=None,
    ))
    await db.flush()


async def _text_replies(db: AsyncSession) -> list[SmsConsent]:
    result = await db.execute(
        select(SmsConsent).where(SmsConsent.source == "text_reply").order_by(SmsConsent.created_at),
    )
    return list(result.scalars())


class TestStop:
    @pytest.mark.asyncio
    async def test_is_kept_as_a_no_and_stops_texts(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=True)
        assert await _texts_go() is True

        assert await sms_keyword_service.handle(_params("STOP")) is None

        [row] = await _text_replies(db)
        assert (row.consented, row.signup_phone, row.provider_message_id) == (False, TENANT, SID_1)
        assert row.phone_hash == phone_lookup_hash(TENANT)
        assert (row.signup_name, row.consent_version, row.consent_text) == (None, None, None)
        assert (row.client_ip, row.user_agent) == (None, None)
        assert await _texts_go() is False

    @pytest.mark.asyncio
    @pytest.mark.parametrize("body", ["stop", " Unsubscribe ", "QUIT"])
    async def test_any_of_twilios_stop_words(self, db: AsyncSession, body: str) -> None:
        await sms_keyword_service.handle(_params(body))

        [row] = await _text_replies(db)
        assert row.consented is False

    @pytest.mark.asyncio
    async def test_from_a_number_that_never_signed_up_is_still_kept(self, db: AsyncSession) -> None:
        await sms_keyword_service.handle(_params("STOP"))

        [row] = await _text_replies(db)
        assert row.consented is False
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_advanced_opt_outs_type_decides(self, db: AsyncSession) -> None:
        """A Messaging Service's own opt-out word, matched by Twilio."""
        await sms_keyword_service.handle(_params("ARRET", OptOutType="STOP"))

        [row] = await _text_replies(db)
        assert row.consented is False

    @pytest.mark.asyncio
    async def test_sent_twice_by_twilio_is_kept_once(self, db: AsyncSession) -> None:
        await sms_keyword_service.handle(_params("STOP"))
        await sms_keyword_service.handle(_params("STOP"))

        assert len(await _text_replies(db)) == 1

    @pytest.mark.asyncio
    async def test_two_stops_are_two_answers(self, db: AsyncSession) -> None:
        await sms_keyword_service.handle(_params("STOP", sid=SID_1))
        await sms_keyword_service.handle(_params("STOP", sid=SID_2))

        assert [row.provider_message_id for row in await _text_replies(db)] == [SID_1, SID_2]

    @pytest.mark.asyncio
    async def test_a_retry_that_loses_the_race_to_insert_is_already_recorded(
        self, db: AsyncSession,
    ) -> None:
        with patch.object(
            sms_consent_repo, "create", side_effect=IntegrityError("INSERT", {}, Exception("unique")),
        ):
            outcome = await sms_keyword_service.record_text_reply(
                TENANT, consented=False, message_sid=SID_1,
            )

        assert outcome == "already_recorded"

    @pytest.mark.asyncio
    async def test_without_a_message_sid_is_not_kept(
        self, db: AsyncSession, no_database, caplog: pytest.LogCaptureFixture,
    ) -> None:
        with caplog.at_level(logging.WARNING, logger=sms_keyword_service.__name__):
            assert await sms_keyword_service.handle(_params("STOP", sid=None)) is None

        assert "without a MessageSid" in caplog.text

    @pytest.mark.asyncio
    async def test_logs_the_sid_and_never_the_number(
        self, db: AsyncSession, caplog: pytest.LogCaptureFixture,
    ) -> None:
        with caplog.at_level(logging.INFO, logger=sms_keyword_service.__name__):
            await sms_keyword_service.handle(_params("STOP"))

        assert SID_1 in caplog.text
        assert "recorded" in caplog.text
        assert "555" not in caplog.text


class TestStart:
    @pytest.mark.asyncio
    async def test_after_a_web_yes_and_a_stop_turns_texts_back_on(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=True)
        await sms_keyword_service.handle(_params("STOP", sid=SID_1))

        assert await sms_keyword_service.handle(_params("START", sid=SID_2)) is None

        stop, start = await _text_replies(db)
        assert (stop.consented, start.consented) == (False, True)
        assert start.provider_message_id == SID_2
        assert await _texts_go() is True

    @pytest.mark.asyncio
    async def test_matches_a_sign_up_typed_another_way(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=True, phone="713-555-0100")

        await sms_keyword_service.handle(_params("unstop"))

        [row] = await _text_replies(db)
        assert row.consented is True

    @pytest.mark.asyncio
    async def test_from_a_number_that_never_signed_up_creates_no_consent(self, db: AsyncSession) -> None:
        assert await sms_keyword_service.handle(_params("START")) is None

        assert await _text_replies(db) == []
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_from_a_number_that_only_ever_said_no_creates_no_consent(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=False)

        await sms_keyword_service.handle(_params("START"))

        assert await _text_replies(db) == []
        assert await _texts_go() is False

    @pytest.mark.asyncio
    async def test_a_yes_on_another_number_doesnt_count(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=True, phone="(713) 555-0199")

        await sms_keyword_service.handle(_params("START"))

        assert await _text_replies(db) == []

    @pytest.mark.asyncio
    async def test_a_texted_start_alone_doesnt_count_as_signing_up(self, db: AsyncSession) -> None:
        """Only a web form yes makes a number eligible, never an earlier text reply."""
        db.add(to_text_reply_consent(e164=TENANT, consented=True, message_sid=SID_1))
        await db.flush()

        assert await sms_keyword_service.record_text_reply(
            TENANT, consented=True, message_sid=SID_2,
        ) == "never_signed_up"

    @pytest.mark.asyncio
    async def test_after_a_web_no_that_followed_a_yes_is_the_newer_choice(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=True)
        await _sign_up(db, consent=False)

        await sms_keyword_service.handle(_params("START"))

        [row] = await _text_replies(db)
        assert row.consented is True
        assert await _texts_go() is True

    @pytest.mark.asyncio
    async def test_sent_twice_by_twilio_is_kept_once(self, db: AsyncSession) -> None:
        await _sign_up(db, consent=True)

        await sms_keyword_service.handle(_params("START"))
        outcome = await sms_keyword_service.record_text_reply(TENANT, consented=True, message_sid=SID_1)

        assert outcome == "already_recorded"
        assert len(await _text_replies(db)) == 1


class TestHelp:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("body", ["HELP", " help ", "INFO"])
    async def test_is_answered_and_nothing_is_stored(self, db: AsyncSession, no_database, body: str) -> None:
        assert await sms_keyword_service.handle(_params(body)) == HELP_REPLY

    @pytest.mark.asyncio
    async def test_already_answered_by_advanced_opt_out_gets_nothing_more(self, no_database) -> None:
        assert await sms_keyword_service.handle(_params("HELP", OptOutType="HELP")) is None


class TestIgnored:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("body", ["Paid, thanks!", "Please stop", "Help me"])
    async def test_an_ordinary_text(self, no_database, body: str) -> None:
        assert await sms_keyword_service.handle(_params(body)) is None

    @pytest.mark.asyncio
    async def test_a_text_to_another_number(self, no_database) -> None:
        assert await sms_keyword_service.handle(_params("STOP", To="+18885550199")) is None
        assert await sms_keyword_service.handle(_params("HELP", To="+18885550199")) is None

    @pytest.mark.asyncio
    @pytest.mark.parametrize("sender", ["whatsapp:+17135550100", "7135550100", ""])
    async def test_a_sender_that_isnt_a_plain_number(self, no_database, sender: str) -> None:
        assert await sms_keyword_service.handle(_params("STOP", From=sender)) is None

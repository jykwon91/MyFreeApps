"""Recording text sign-ups, and who may read them."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.sms_consent_constants import SMS_CONSENT_VERSION
from app.schemas.rent.sms_signup_request import SmsSignupRequest
from app.services.rent import sms_consent_service
from app.services.rent.sms_consent_access import may_view_sms_consents
from app.services.rent.sms_consents_not_allowed_error import SmsConsentsNotAllowedError
from app.services.rent.sms_signup_version_mismatch_error import SmsSignupVersionMismatchError

_SENDER = uuid.UUID("33333333-3333-4333-8333-333333333333")


@pytest.fixture(autouse=True)
def _service_on_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db
        await db.commit()

    with (
        patch.object(sms_consent_service, "unit_of_work", _session),
        patch.object(sms_consent_service, "AsyncSessionLocal", _session),
    ):
        yield


def _signup(name: str = "Ana Lopez", phone: str = "713-555-0142", *, consent: bool = True) -> SmsSignupRequest:
    return SmsSignupRequest(
        full_name=name, mobile_phone=phone, consent=consent, consent_version=SMS_CONSENT_VERSION,
    )


class TestRecord:
    @pytest.mark.asyncio
    async def test_name_and_number_are_encrypted_at_rest(self, db: AsyncSession) -> None:
        await sms_consent_service.record_signup(_signup(), client_ip="198.51.100.7", user_agent=None)

        raw_name, raw_phone = (
            await db.execute(text("SELECT signup_name, signup_phone FROM sms_consents"))
        ).one()
        assert "Ana" not in raw_name
        assert "5550142" not in raw_phone

    @pytest.mark.asyncio
    async def test_every_submission_is_its_own_row(self, db: AsyncSession) -> None:
        """Same number twice, the same number under another name, and another number: three rows."""
        await sms_consent_service.record_signup(_signup(), client_ip=None, user_agent=None)
        await sms_consent_service.record_signup(_signup(consent=False), client_ip=None, user_agent=None)
        await sms_consent_service.record_signup(_signup("Other Name"), client_ip=None, user_agent=None)
        await sms_consent_service.record_signup(_signup(phone="+1 832 555 0199"), client_ip=None, user_agent=None)

        with patch.object(settings, "sms_sender_user_id", str(_SENDER)):
            rows = await sms_consent_service.list_for_viewer(_SENDER)

        assert len(rows) == 4
        assert sorted(row.signup_phone for row in rows) == [
            "+17135550142", "+17135550142", "+17135550142", "+18325550199",
        ]

    @pytest.mark.asyncio
    async def test_an_old_version_is_refused_before_anything_is_stored(self, db: AsyncSession) -> None:
        stale = _signup().model_copy(update={"consent_version": "1999-01-01"})

        with pytest.raises(SmsSignupVersionMismatchError):
            await sms_consent_service.record_signup(stale, client_ip=None, user_agent=None)

        assert (await db.execute(text("SELECT count(*) FROM sms_consents"))).scalar_one() == 0

    @pytest.mark.asyncio
    async def test_a_long_user_agent_is_cut_to_the_column(self, db: AsyncSession) -> None:
        await sms_consent_service.record_signup(_signup(), client_ip=None, user_agent="u" * 900)

        stored = (await db.execute(text("SELECT user_agent FROM sms_consents"))).scalar_one()
        assert len(stored) == 500


class TestWhoMayView:
    @pytest.mark.parametrize(
        ("configured", "allowed"),
        [
            (str(_SENDER), True),
            (f"  {_SENDER}  ", True),
            ("", False),
            ("not-an-id", False),
            (str(uuid.uuid4()), False),
        ],
        ids=["the-sender", "padded", "unset", "invalid", "another-account"],
    )
    def test_only_the_configured_sender(self, configured: str, allowed: bool) -> None:
        with patch.object(settings, "sms_sender_user_id", configured):
            assert may_view_sms_consents(_SENDER) is allowed

    @pytest.mark.asyncio
    async def test_anyone_else_is_refused(self, db: AsyncSession) -> None:
        await sms_consent_service.record_signup(_signup(), client_ip=None, user_agent=None)

        with patch.object(settings, "sms_sender_user_id", ""), pytest.raises(SmsConsentsNotAllowedError):
            await sms_consent_service.list_for_viewer(_SENDER)

"""The test-mode helpers the text sign-up E2E spec uses."""
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import phone_lookup_hash
from app.core.sms_consent_constants import SMS_CONSENT_TEXT, SMS_CONSENT_VERSION
from app.models.rent.sms_consent import SmsConsent
from app.models.user.user import User
from app.schemas.rent.sms_text_reply_seed_request import SmsTextReplySeedRequest
from app.services.rent import sms_keyword_service
from app.test_helpers.sms_consent_seed import (
    become_sms_sender,
    delete_sms_consents,
    delete_text_replies,
    list_sms_consents,
    list_text_replies,
    record_text_reply,
    restore_sms_sender,
)

SID_STOP = "SM" + "3" * 32
SID_START = "SM" + "4" * 32


@pytest.fixture(autouse=True)
def _helpers_on_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db
        await db.commit()

    with (
        patch("app.test_helpers.sms_consent_seed.AsyncSessionLocal", _session),
        patch("app.test_helpers.sms_consent_seed.unit_of_work", _session),
        patch.object(sms_keyword_service, "unit_of_work", _session),
        patch.object(settings, "allow_test_admin_promotion", True),
    ):
        yield


async def _add(db: AsyncSession, name: str) -> None:
    db.add(SmsConsent(
        signup_name=name,
        signup_phone="+17135550100",
        phone_hash=phone_lookup_hash("+17135550100"),
        consented=True,
        consent_version=SMS_CONSENT_VERSION,
        consent_text=SMS_CONSENT_TEXT,
        client_ip="127.0.0.1",
    ))
    await db.commit()


@pytest.mark.asyncio
async def test_lists_only_the_marked_sign_ups(db: AsyncSession) -> None:
    await _add(db, "Tenant e2e-marker-1")
    await _add(db, "Someone else")

    [found] = await list_sms_consents(name_contains="e2e-marker-1")

    assert found.signup_name == "Tenant e2e-marker-1"
    assert found.consent_text == SMS_CONSENT_TEXT
    assert str(found.client_ip) == "127.0.0.1"


@pytest.mark.asyncio
async def test_deletes_the_marked_sign_ups_and_leaves_the_rest(db: AsyncSession) -> None:
    await _add(db, "Tenant e2e-marker-2")
    await _add(db, "Kept tenant")

    await delete_sms_consents(name_contains="e2e-marker-2")

    remaining = (await db.execute(select(SmsConsent.signup_name))).scalars().all()
    assert remaining == ["Kept tenant"]


@pytest.mark.asyncio
async def test_a_delete_that_matches_nothing_is_a_404() -> None:
    with pytest.raises(HTTPException) as raised:
        await delete_sms_consents(name_contains="e2e-nothing-here")
    assert raised.value.status_code == 404


@pytest.mark.asyncio
async def test_the_sender_swap_puts_the_booted_value_back() -> None:
    user = User(id=uuid.uuid4(), email="e2e@example.com")
    with patch.object(settings, "sms_sender_user_id", "booted-value"):
        await become_sms_sender(user)
        await become_sms_sender(user)
        assert settings.sms_sender_user_id == str(user.id)

        await restore_sms_sender()

        assert settings.sms_sender_user_id == "booted-value"


@pytest.mark.asyncio
async def test_off_outside_test_mode() -> None:
    with patch.object(settings, "allow_test_admin_promotion", False), pytest.raises(HTTPException) as raised:
        await list_sms_consents(name_contains="e2e-marker-3")
    assert raised.value.status_code == 404


@pytest.mark.asyncio
async def test_records_lists_and_deletes_text_replies(db: AsyncSession) -> None:
    await _add(db, "Tenant e2e-marker-4")

    stop = await record_text_reply(SmsTextReplySeedRequest(phone="+17135550100", keyword="stop", message_sid=SID_STOP))
    start = await record_text_reply(
        SmsTextReplySeedRequest(phone="+17135550100", keyword="start", message_sid=SID_START),
    )
    found = await list_text_replies(message_sid=[SID_STOP, SID_START])

    assert (stop.outcome, start.outcome) == ("recorded", "recorded")
    assert {(row.provider_message_id, row.consented, row.source) for row in found} == {
        (SID_STOP, False, "text_reply"), (SID_START, True, "text_reply"),
    }

    await delete_text_replies(message_sid=[SID_STOP, SID_START])

    assert await list_text_replies(message_sid=[SID_STOP, SID_START]) == []
    names = (await db.execute(select(SmsConsent.signup_name))).scalars().all()
    assert names == ["Tenant e2e-marker-4"]


@pytest.mark.asyncio
async def test_a_start_from_a_number_that_never_signed_up_records_nothing() -> None:
    outcome = await record_text_reply(
        SmsTextReplySeedRequest(phone="+18325550173", keyword="start", message_sid=SID_START),
    )

    assert outcome.outcome == "never_signed_up"
    assert await list_text_replies(message_sid=[SID_START]) == []


@pytest.mark.asyncio
async def test_a_text_reply_needs_an_e164_number() -> None:
    with pytest.raises(HTTPException) as raised:
        await record_text_reply(SmsTextReplySeedRequest(phone="713-555-0100", keyword="stop", message_sid=SID_STOP))
    assert raised.value.status_code == 422


@pytest.mark.asyncio
async def test_text_reply_helpers_are_off_outside_test_mode() -> None:
    with patch.object(settings, "allow_test_admin_promotion", False):
        for call in (
            record_text_reply(SmsTextReplySeedRequest(phone="+17135550100", keyword="stop", message_sid=SID_STOP)),
            list_text_replies(message_sid=[SID_STOP]),
            delete_text_replies(message_sid=[SID_STOP]),
        ):
            with pytest.raises(HTTPException) as raised:
                await call
            assert raised.value.status_code == 404

"""HTTP contract of the text sign-up routes.

``POST /sms-consents/public`` (the browser's ``/api/sms-consents/public``) is
the public ``/sms-signup`` page; ``GET /sms-consents`` is the texting
account's list. Each request runs through the real service on the test
database, so what's stored is checked as well as what's answered.
"""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit
from app.core.auth import current_active_user
from app.core.config import settings
from app.core.sms_consent_constants import (
    SMS_CONSENT_TEXT,
    SMS_CONSENT_VERSION,
    SMS_SIGNUP_RATE_LIMIT_MAX,
)
from app.main import app
from app.mappers.sms_consent_mapper import to_text_reply_consent
from app.models.rent.sms_consent import SmsConsent
from app.models.user.user import User
from tests.app_route_paths import app_route_paths

_SENDER_ID = uuid.UUID("11111111-1111-4111-8111-111111111111")
_OTHER_ID = uuid.UUID("22222222-2222-4222-8222-222222222222")


def _body(**overrides: object) -> dict[str, object]:
    body: dict[str, object] = {
        "full_name": "Ravi Shah",
        "mobile_phone": "(713) 555-0100",
        "consent": True,
        "consent_version": SMS_CONSENT_VERSION,
    }
    body.update(overrides)
    return body


@pytest.fixture(autouse=True)
def _service_on_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db
        await db.commit()

    rate_limit.sms_signup_limiter.reset()
    with (
        patch("app.services.rent.sms_consent_service.unit_of_work", _session),
        patch("app.services.rent.sms_consent_service.AsyncSessionLocal", _session),
        patch.object(settings, "turnstile_secret_key", ""),
        patch.object(settings, "sms_sender_user_id", str(_SENDER_ID)),
    ):
        yield
    rate_limit.sms_signup_limiter.reset()
    app.dependency_overrides.pop(current_active_user, None)


def _signed_in_as(user_id: uuid.UUID) -> None:
    app.dependency_overrides[current_active_user] = lambda: User(id=user_id, email="landlord@example.com")


async def _stored(db: AsyncSession) -> list[SmsConsent]:
    return list((await db.execute(select(SmsConsent).order_by(SmsConsent.created_at))).scalars())


class TestSubmit:
    @pytest.mark.asyncio
    async def test_a_sign_up_is_stored_with_the_exact_wording(self, db: AsyncSession) -> None:
        response = TestClient(app).post(
            "/sms-consents/public", json=_body(), headers={"User-Agent": "e2e-browser"},
        )

        assert response.status_code == 200
        assert response.json() == {"status": "received"}
        [row] = await _stored(db)
        assert row.signup_name == "Ravi Shah"
        assert row.signup_phone == "+17135550100"
        assert row.consented is True
        assert row.consent_version == SMS_CONSENT_VERSION
        assert row.consent_text == SMS_CONSENT_TEXT
        assert row.source == "web_form"
        assert row.provider_message_id is None
        assert row.user_agent == "e2e-browser"
        assert row.client_ip

    @pytest.mark.asyncio
    async def test_the_box_is_optional_and_a_no_is_recorded(self, db: AsyncSession) -> None:
        body = _body()
        del body["consent"]

        response = TestClient(app).post("/sms-consents/public", json=body)

        assert response.status_code == 200
        [row] = await _stored(db)
        assert row.consented is False

    @pytest.mark.asyncio
    async def test_the_answer_never_says_whether_a_number_was_seen_before(self, db: AsyncSession) -> None:
        client = TestClient(app)
        first = client.post("/sms-consents/public", json=_body())
        again = client.post("/sms-consents/public", json=_body(full_name="Someone Else", consent=False))

        assert (first.status_code, first.json()) == (again.status_code, again.json())
        assert [row.consented for row in await _stored(db)] == [True, False]

    @pytest.mark.parametrize(
        "overrides",
        [
            {"mobile_phone": "555-0100"},
            {"mobile_phone": "+44 20 7946 0958"},
            {"mobile_phone": "not a number"},
            {"full_name": "   "},
            {"full_name": "x" * 201},
            {"tenant_id": str(uuid.uuid4())},
        ],
        ids=["too-short", "not-us", "letters", "blank-name", "long-name", "extra-field"],
    )
    @pytest.mark.asyncio
    async def test_an_invalid_body_is_refused_and_nothing_stored(
        self, db: AsyncSession, overrides: dict[str, object],
    ) -> None:
        response = TestClient(app).post("/sms-consents/public", json=_body(**overrides))

        assert response.status_code == 422
        assert await _stored(db) == []

    @pytest.mark.asyncio
    async def test_a_page_showing_other_wording_is_told_to_reload(self, db: AsyncSession) -> None:
        response = TestClient(app).post("/sms-consents/public", json=_body(consent_version="2000-01-01"))

        assert response.status_code == 409
        assert "Reload" in response.json()["detail"]
        assert await _stored(db) == []

    @pytest.mark.asyncio
    async def test_nothing_is_texted_or_emailed(self, db: AsyncSession) -> None:
        with (
            patch("app.services.system.sms_service.send_or_raise") as send_text,
            patch("app.services.system.email_service.send_email", new=AsyncMock()) as send_email,
        ):
            response = TestClient(app).post("/sms-consents/public", json=_body())

        assert response.status_code == 200
        send_text.assert_not_called()
        send_email.assert_not_called()

    def test_each_network_is_limited(self) -> None:
        client = TestClient(app)
        for _ in range(SMS_SIGNUP_RATE_LIMIT_MAX):
            assert client.post("/sms-consents/public", json=_body()).status_code == 200

        assert client.post("/sms-consents/public", json=_body()).status_code == 429

    @pytest.mark.asyncio
    async def test_captcha_is_required_when_turnstile_is_on(self, db: AsyncSession) -> None:
        with patch.object(settings, "turnstile_secret_key", "configured-secret"):
            response = TestClient(app).post("/sms-consents/public", json=_body())

        assert response.status_code == 400
        assert response.json() == {"detail": "Captcha token required"}
        assert await _stored(db) == []

    @pytest.mark.asyncio
    async def test_a_passing_captcha_is_accepted(self, db: AsyncSession) -> None:
        verify = AsyncMock(return_value=(True, []))
        with (
            patch.object(settings, "turnstile_secret_key", "configured-secret"),
            patch("app.core.rate_limit.verify_turnstile_token", verify),
        ):
            response = TestClient(app).post(
                "/sms-consents/public", json=_body(), headers={"X-Turnstile-Token": "token"},
            )

        assert response.status_code == 200
        assert len(await _stored(db)) == 1

    def test_not_mounted_under_api(self) -> None:
        paths = app_route_paths()
        assert "/sms-consents/public" in paths
        assert "/api/sms-consents/public" not in paths


class TestList:
    def test_signed_out_is_refused(self) -> None:
        assert TestClient(app).get("/sms-consents").status_code == 401

    @pytest.mark.asyncio
    async def test_another_account_is_refused_and_sees_nothing(self, db: AsyncSession) -> None:
        TestClient(app).post("/sms-consents/public", json=_body())
        _signed_in_as(_OTHER_ID)

        response = TestClient(app).get("/sms-consents")

        assert response.status_code == 403
        assert "Ravi" not in response.text

    @pytest.mark.asyncio
    async def test_the_texting_account_sees_every_sign_up_newest_first(self, db: AsyncSession) -> None:
        client = TestClient(app)
        client.post("/sms-consents/public", json=_body(full_name="First Tenant"))
        client.post("/sms-consents/public", json=_body(full_name="Second Tenant", consent=False))
        _signed_in_as(_SENDER_ID)

        response = client.get("/sms-consents")

        assert response.status_code == 200
        rows = response.json()
        assert [(r["signup_name"], r["consented"]) for r in rows] == [
            ("Second Tenant", False),
            ("First Tenant", True),
        ]
        assert rows[0]["signup_phone"] == "+17135550100"
        assert rows[0]["consent_version"] == SMS_CONSENT_VERSION
        assert rows[0]["source"] == "web_form"
        assert set(rows[0]) == {
            "id", "source", "signup_name", "signup_phone", "consented", "consent_version",
            "created_at",
        }

    @pytest.mark.asyncio
    async def test_a_texted_stop_shows_as_a_text_reply_with_no_name(self, db: AsyncSession) -> None:
        TestClient(app).post("/sms-consents/public", json=_body())
        db.add(to_text_reply_consent(e164="+17135550100", consented=False, message_sid="SM" + "b" * 32))
        await db.commit()
        _signed_in_as(_SENDER_ID)

        response = TestClient(app).get("/sms-consents")

        assert response.status_code == 200
        reply, signup = response.json()
        assert (reply["source"], reply["consented"], reply["signup_phone"]) == (
            "text_reply", False, "+17135550100",
        )
        assert reply["signup_name"] is None
        assert reply["consent_version"] is None
        assert "SM" + "b" * 32 not in response.text
        assert (signup["source"], signup["signup_name"]) == ("web_form", "Ravi Shah")


class TestAccess:
    def test_signed_out_is_refused(self) -> None:
        assert TestClient(app).get("/sms-consents/access").status_code == 401

    @pytest.mark.parametrize(("user_id", "can_view"), [(_SENDER_ID, True), (_OTHER_ID, False)])
    def test_says_whether_this_account_sends_the_texts(self, user_id: uuid.UUID, can_view: bool) -> None:
        _signed_in_as(user_id)

        response = TestClient(app).get("/sms-consents/access")

        assert response.status_code == 200
        assert response.json() == {"can_view": can_view}

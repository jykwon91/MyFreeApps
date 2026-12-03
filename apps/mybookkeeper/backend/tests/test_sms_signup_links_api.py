"""A tenant's own text sign-up link, end to end through the HTTP routes.

The landlord makes a link (``POST /rent-reminders/tenants/{id}/signup-link``);
the tenant's page checks it (``GET /sms-consents/public/{token}``) and sends
the answer (``POST /sms-consents/public/{token}``). Each request runs the real
services on the test database, so what's stored is checked with what's
answered.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import rent_reminders as rent_reminders_api
from app.core import rate_limit
from app.core.config import settings
from app.core.context import RequestContext
from app.core.permissions import reject_demo_org_write
from app.core.security import sms_signup_link_token_hash
from app.core.sms_consent_constants import SMS_CONSENT_TEXT, SMS_CONSENT_VERSION
from app.core.sms_signup_link_constants import (
    SMS_SIGNUP_LINK_INVALID_DETAIL,
    SMS_SIGNUP_LINK_TTL_DAYS,
)
from app.main import app
from app.models.applicants.applicant import Applicant
from app.models.applicants.applicant_event import ApplicantEvent
from app.models.organization.organization_member import OrgRole
from app.models.rent.sms_consent import SmsConsent
from app.models.rent.sms_signup_link import SmsSignupLink
from app.services.applicants import applicant_contact_service
from app.services.rent import sms_consent_service, sms_signup_link_service
from app.services.rent.contact_phone_change_notice import ContactPhoneChangeNotice

_ORG = uuid.UUID("33333333-3333-4333-8333-333333333333")
_LANDLORD = uuid.UUID("44444444-4444-4444-8444-444444444444")
_FRONTEND = "https://mbk.example"
_TENANT_NAME = "Priya Raman"
_ON_FILE = "(713) 555-0199"


@pytest.fixture(autouse=True)
def _services_on_the_test_session(db: AsyncSession) -> Iterator[AsyncMock]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db
        await db.commit()

    rate_limit.sms_signup_limiter.reset()
    rate_limit.sms_signup_link_check_limiter.reset()
    rent_reminders_api._signup_link_limiter.reset()
    send_email = AsyncMock(return_value=True)
    with (
        patch.object(sms_signup_link_service, "unit_of_work", _session),
        patch.object(sms_consent_service, "unit_of_work", _session),
        patch.object(sms_signup_link_service, "AsyncSessionLocal", _session),
        patch.object(sms_signup_link_service.email_service, "send_email", send_email),
        patch.object(
            sms_signup_link_service.user_repo,
            "get_by_id",
            AsyncMock(return_value=SimpleNamespace(email="landlord@example.com")),
        ),
        patch.object(settings, "turnstile_secret_key", ""),
        patch.object(settings, "frontend_url", _FRONTEND),
        patch.object(settings, "sms_sender_user_id", str(_LANDLORD)),
    ):
        yield send_email
    rate_limit.sms_signup_limiter.reset()
    rate_limit.sms_signup_link_check_limiter.reset()
    rent_reminders_api._signup_link_limiter.reset()
    app.dependency_overrides.clear()


@pytest.fixture
def send_email(_services_on_the_test_session: AsyncMock) -> AsyncMock:
    return _services_on_the_test_session


def _as_landlord(organization_id: uuid.UUID = _ORG) -> None:
    ctx = RequestContext(organization_id=organization_id, user_id=_LANDLORD, org_role=OrgRole.OWNER)
    app.dependency_overrides[reject_demo_org_write] = lambda: ctx


async def _tenant(db: AsyncSession, *, phone: str | None = _ON_FILE) -> Applicant:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=_ORG, user_id=_LANDLORD,
        stage="lease_signed", legal_name=_TENANT_NAME, contact_phone=phone,
    )
    db.add(applicant)
    await db.commit()
    return applicant


def _make_link(applicant: Applicant) -> str:
    _as_landlord()
    response = TestClient(app).post(f"/rent-reminders/tenants/{applicant.id}/signup-link")
    assert response.status_code == 201
    url = response.json()["url"]
    assert url.startswith(f"{_FRONTEND}/sms-signup/")
    return url.rsplit("/", 1)[1]


def _answer(token: str, **overrides: object):
    body: dict[str, object] = {
        "mobile_phone": "(713) 555-0100",
        "consent": True,
        "consent_version": SMS_CONSENT_VERSION,
    }
    body.update(overrides)
    return TestClient(app).post(
        f"/sms-consents/public/{token}", json=body, headers={"User-Agent": "tenant-phone"},
    )


async def _consents(db: AsyncSession) -> list[SmsConsent]:
    return list((await db.execute(select(SmsConsent).order_by(SmsConsent.created_at))).scalars())


async def _links(db: AsyncSession) -> list[SmsSignupLink]:
    return list((await db.execute(select(SmsSignupLink))).scalars())


async def _phone_events(db: AsyncSession, applicant: Applicant) -> list[ApplicantEvent]:
    rows = await db.execute(
        select(ApplicantEvent).where(
            ApplicantEvent.applicant_id == applicant.id,
            ApplicantEvent.event_type == "contact_phone_changed",
        ),
    )
    return list(rows.scalars())


async def _expire_all(db: AsyncSession) -> None:
    for link in await _links(db):
        link.created_at = _dt.datetime.now(_dt.UTC) - _dt.timedelta(days=SMS_SIGNUP_LINK_TTL_DAYS + 2)
        link.expires_at = _dt.datetime.now(_dt.UTC) - _dt.timedelta(minutes=1)
    await db.commit()


class TestMakingALink:
    @pytest.mark.asyncio
    async def test_only_the_code_of_the_token_is_stored(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)

        token = _make_link(applicant)

        [link] = await _links(db)
        assert link.applicant_id == applicant.id
        assert link.organization_id == _ORG
        assert link.user_id == _LANDLORD
        assert link.used_at is None
        assert link.token_hash == sms_signup_link_token_hash(token)
        assert token not in link.token_hash
        assert len(token) >= 40

    @pytest.mark.asyncio
    async def test_it_works_for_thirty_days(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        before = _dt.datetime.now(_dt.UTC)

        _as_landlord()
        response = TestClient(app).post(f"/rent-reminders/tenants/{applicant.id}/signup-link")

        expires = _dt.datetime.fromisoformat(response.json()["expires_at"])
        assert _dt.timedelta(days=SMS_SIGNUP_LINK_TTL_DAYS) <= expires - before
        assert expires - before < _dt.timedelta(days=SMS_SIGNUP_LINK_TTL_DAYS, minutes=1)

    @pytest.mark.asyncio
    async def test_each_link_is_new(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)

        assert _make_link(applicant) != _make_link(applicant)
        assert len(await _links(db)) == 2

    @pytest.mark.asyncio
    async def test_another_workspace_s_tenant_is_404(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)

        _as_landlord(organization_id=uuid.uuid4())
        response = TestClient(app).post(f"/rent-reminders/tenants/{applicant.id}/signup-link")

        assert response.status_code == 404
        assert await _links(db) == []

    @pytest.mark.asyncio
    @pytest.mark.parametrize("sender", [str(uuid.uuid4()), ""], ids=["another_account", "none_set"])
    async def test_an_account_that_cant_send_texts_gets_no_link(
        self, db: AsyncSession, sender: str,
    ) -> None:
        applicant = await _tenant(db)

        _as_landlord()
        with patch.object(settings, "sms_sender_user_id", sender):
            response = TestClient(app).post(f"/rent-reminders/tenants/{applicant.id}/signup-link")

        assert response.status_code == 403
        assert await _links(db) == []

    @pytest.mark.asyncio
    async def test_an_ended_tenancy_gets_no_link(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        applicant.tenant_ended_at = _dt.datetime.now(_dt.UTC)
        await db.commit()

        _as_landlord()
        response = TestClient(app).post(f"/rent-reminders/tenants/{applicant.id}/signup-link")

        assert response.status_code == 404
        assert await _links(db) == []

    def test_needs_a_signed_in_landlord(self) -> None:
        response = TestClient(app).post(f"/rent-reminders/tenants/{uuid.uuid4()}/signup-link")
        assert response.status_code == 401


class TestOpeningTheLink:
    @pytest.mark.asyncio
    async def test_a_live_link_says_only_that_it_works(self, db: AsyncSession) -> None:
        token = _make_link(await _tenant(db))

        response = TestClient(app).get(f"/sms-consents/public/{token}")

        assert (response.status_code, response.json()) == (200, {"status": "valid"})
        assert _TENANT_NAME.split()[0] not in response.text
        assert "555" not in response.text

    @pytest.mark.asyncio
    async def test_unknown_expired_and_used_links_get_the_same_404(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        used = _make_link(applicant)
        assert _answer(used).status_code == 200
        expired = _make_link(applicant)
        await _expire_all(db)
        client = TestClient(app)

        answers = [
            client.get(f"/sms-consents/public/{token}")
            for token in ("not-a-real-token", "x" * 500, used, expired)
        ]

        assert {(r.status_code, r.json()["detail"]) for r in answers} == {
            (404, SMS_SIGNUP_LINK_INVALID_DETAIL),
        }

    @pytest.mark.asyncio
    async def test_a_deleted_tenant_s_link_stops_working(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        token = _make_link(applicant)
        applicant.deleted_at = _dt.datetime.now(_dt.UTC)
        await db.commit()

        assert TestClient(app).get(f"/sms-consents/public/{token}").status_code == 404
        assert _answer(token).status_code == 404
        assert await _consents(db) == []


class TestEndedTenancy:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("ending", ["ended", "back_to_applicant"])
    async def test_a_link_stops_working_and_changes_nothing(
        self, db: AsyncSession, send_email: AsyncMock, ending: str,
    ) -> None:
        applicant = await _tenant(db)
        token = _make_link(applicant)
        if ending == "ended":
            applicant.tenant_ended_at = _dt.datetime.now(_dt.UTC)
        else:
            applicant.stage = "approved"
        await db.commit()

        assert TestClient(app).get(f"/sms-consents/public/{token}").status_code == 404
        assert _answer(token).status_code == 404

        assert await _consents(db) == []
        await db.refresh(applicant)
        assert applicant.contact_phone == _ON_FILE
        assert await _phone_events(db, applicant) == []
        [link] = await _links(db)
        assert link.used_at is None
        send_email.assert_not_awaited()


class TestOneAnswerRetiresEveryLink:
    @pytest.mark.asyncio
    async def test_a_yes_through_one_link_stops_the_others(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        first, second = _make_link(applicant), _make_link(applicant)

        assert _answer(first).status_code == 200

        client = TestClient(app)
        assert client.get(f"/sms-consents/public/{second}").status_code == 404
        assert _answer(second, mobile_phone="(713) 555-0142").status_code == 404
        assert len(await _consents(db)) == 1
        await db.refresh(applicant)
        assert applicant.contact_phone == "+17135550100"
        assert all(link.used_at is not None for link in await _links(db))

    @pytest.mark.asyncio
    async def test_another_tenant_s_link_keeps_working(self, db: AsyncSession) -> None:
        first = _make_link(await _tenant(db))
        other = _make_link(await _tenant(db))

        assert _answer(first).status_code == 200

        assert TestClient(app).get(f"/sms-consents/public/{other}").status_code == 200

    @pytest.mark.asyncio
    async def test_a_no_leaves_every_link_working(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        first, second = _make_link(applicant), _make_link(applicant)

        assert _answer(first, consent=False).status_code == 200

        client = TestClient(app)
        assert client.get(f"/sms-consents/public/{first}").status_code == 200
        assert client.get(f"/sms-consents/public/{second}").status_code == 200

    @pytest.mark.asyncio
    async def test_the_landlord_changing_the_number_stops_every_link(
        self, db: AsyncSession, send_email: AsyncMock,
    ) -> None:
        applicant = await _tenant(db)
        first, second = _make_link(applicant), _make_link(applicant)

        with (
            patch.object(applicant_contact_service, "unit_of_work", sms_signup_link_service.unit_of_work),
            patch.object(applicant_contact_service.applicant_service, "get_applicant", new=AsyncMock()),
        ):
            await applicant_contact_service.update_contact_phone(
                organization_id=_ORG, user_id=_LANDLORD, applicant_id=applicant.id,
                contact_phone="+12815550100",
            )

        for token in (first, second):
            assert _answer(token).status_code == 404
        await db.refresh(applicant)
        assert applicant.contact_phone == "+12815550100"
        assert await _consents(db) == []
        send_email.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_the_landlord_saving_the_same_number_keeps_the_links(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        token = _make_link(applicant)

        with (
            patch.object(applicant_contact_service, "unit_of_work", sms_signup_link_service.unit_of_work),
            patch.object(applicant_contact_service.applicant_service, "get_applicant", new=AsyncMock()),
        ):
            await applicant_contact_service.update_contact_phone(
                organization_id=_ORG, user_id=_LANDLORD, applicant_id=applicant.id,
                contact_phone="+17135550199",
            )

        assert TestClient(app).get(f"/sms-consents/public/{token}").status_code == 200


class TestAnswering:
    @pytest.mark.asyncio
    async def test_a_yes_with_a_new_number_updates_the_record_and_emails_the_landlord(
        self, db: AsyncSession, send_email: AsyncMock,
    ) -> None:
        applicant = await _tenant(db)
        token = _make_link(applicant)

        response = _answer(token)

        assert (response.status_code, response.json()) == (200, {"status": "received"})
        [consent] = await _consents(db)
        assert consent.applicant_id == applicant.id
        assert consent.signup_name is None
        assert consent.signup_phone == "+17135550100"
        assert consent.consented is True
        assert consent.source == "web_form"
        assert consent.consent_version == SMS_CONSENT_VERSION
        assert consent.consent_text == SMS_CONSENT_TEXT
        assert consent.user_agent == "tenant-phone"
        [link] = await _links(db)
        assert link.used_at is not None
        await db.refresh(applicant)
        assert applicant.contact_phone == "+17135550100"
        [event] = await _phone_events(db, applicant)
        assert (event.actor, event.payload) == ("applicant", {"change": "changed"})
        [to, subject, body] = send_email.await_args.args
        assert to == ["landlord@example.com"]
        assert _TENANT_NAME in subject
        assert _ON_FILE in body and "+17135550100" in body

    @pytest.mark.asyncio
    async def test_a_yes_for_a_tenant_with_no_number_adds_it(
        self, db: AsyncSession, send_email: AsyncMock,
    ) -> None:
        applicant = await _tenant(db, phone=None)

        _answer(_make_link(applicant))

        await db.refresh(applicant)
        assert applicant.contact_phone == "+17135550100"
        [event] = await _phone_events(db, applicant)
        assert event.payload == {"change": "added"}
        assert "none on file" in send_email.await_args.args[2]

    @pytest.mark.asyncio
    async def test_a_yes_with_the_number_on_file_changes_nothing_else(
        self, db: AsyncSession, send_email: AsyncMock,
    ) -> None:
        applicant = await _tenant(db, phone="713-555-0100")

        assert _answer(_make_link(applicant)).status_code == 200

        await db.refresh(applicant)
        assert applicant.contact_phone == "713-555-0100"
        assert await _phone_events(db, applicant) == []
        send_email.assert_not_awaited()
        [link] = await _links(db)
        assert link.used_at is not None

    @pytest.mark.asyncio
    async def test_an_unticked_box_is_saved_as_a_no_and_changes_nothing(
        self, db: AsyncSession, send_email: AsyncMock,
    ) -> None:
        applicant = await _tenant(db)
        token = _make_link(applicant)

        response = _answer(token, consent=False)

        assert (response.status_code, response.json()) == (200, {"status": "received"})
        [consent] = await _consents(db)
        assert (consent.consented, consent.applicant_id) == (False, applicant.id)
        await db.refresh(applicant)
        assert applicant.contact_phone == _ON_FILE
        assert await _phone_events(db, applicant) == []
        send_email.assert_not_awaited()
        # Still live, so the tenant can change their mind.
        [link] = await _links(db)
        assert link.used_at is None
        assert _answer(token).status_code == 200

    @pytest.mark.asyncio
    async def test_a_used_link_refuses_and_saves_nothing(self, db: AsyncSession) -> None:
        token = _make_link(await _tenant(db))
        assert _answer(token).status_code == 200

        again = _answer(token, mobile_phone="(713) 555-0142")

        assert (again.status_code, again.json()["detail"]) == (404, SMS_SIGNUP_LINK_INVALID_DETAIL)
        assert len(await _consents(db)) == 1

    @pytest.mark.asyncio
    @pytest.mark.parametrize("token", ["not-a-real-token", "y" * 500])
    async def test_an_unknown_link_never_becomes_an_unlinked_answer(
        self, db: AsyncSession, token: str,
    ) -> None:
        await _tenant(db)

        response = _answer(token)

        assert (response.status_code, response.json()["detail"]) == (404, SMS_SIGNUP_LINK_INVALID_DETAIL)
        assert await _consents(db) == []

    @pytest.mark.asyncio
    async def test_an_expired_link_refuses(self, db: AsyncSession) -> None:
        applicant = await _tenant(db)
        token = _make_link(applicant)
        await _expire_all(db)

        assert _answer(token).status_code == 404
        assert await _consents(db) == []
        await db.refresh(applicant)
        assert applicant.contact_phone == _ON_FILE

    @pytest.mark.asyncio
    async def test_an_out_of_date_page_is_409(self, db: AsyncSession) -> None:
        token = _make_link(await _tenant(db))

        assert _answer(token, consent_version="2000-01-01").status_code == 409
        assert await _consents(db) == []

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "overrides",
        [{"mobile_phone": "555-0100"}, {"mobile_phone": "+44 20 7946 0958"}, {"full_name": "Someone"}],
    )
    async def test_a_bad_body_is_422(self, db: AsyncSession, overrides: dict[str, object]) -> None:
        token = _make_link(await _tenant(db))

        assert _answer(token, **overrides).status_code == 422
        assert await _consents(db) == []

    @pytest.mark.asyncio
    async def test_the_open_page_still_needs_a_name_and_links_no_tenant(self, db: AsyncSession) -> None:
        await _tenant(db)
        client = TestClient(app)
        body = {"mobile_phone": "(713) 555-0100", "consent": True, "consent_version": SMS_CONSENT_VERSION}

        assert client.post("/sms-consents/public", json=body).status_code == 422
        assert client.post("/sms-consents/public", json={**body, "full_name": "Ravi"}).status_code == 200
        [consent] = await _consents(db)
        assert (consent.signup_name, consent.applicant_id) == ("Ravi", None)


class TestLandlordEmail:
    @pytest.mark.asyncio
    async def test_a_failed_email_is_reported_not_raised(self, send_email: AsyncMock) -> None:
        send_email.return_value = False
        notice = ContactPhoneChangeNotice(
            landlord_user_id=_LANDLORD, tenant_name=None, old_phone=None, new_phone="+17135550100",
        )

        assert await sms_signup_link_service.email_landlord_phone_change(notice) is False
        assert "Your tenant" in send_email.await_args.args[1]

    @pytest.mark.asyncio
    async def test_a_landlord_with_no_email_gets_none(self, send_email: AsyncMock) -> None:
        notice = ContactPhoneChangeNotice(
            landlord_user_id=_LANDLORD, tenant_name="A", old_phone=None, new_phone="+17135550100",
        )
        with patch.object(
            sms_signup_link_service.user_repo, "get_by_id", AsyncMock(return_value=None),
        ):
            assert await sms_signup_link_service.email_landlord_phone_change(notice) is False
        send_email.assert_not_awaited()

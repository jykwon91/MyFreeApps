"""Hosts can add, change and remove a tenant's phone number.

The number is what rent reminder texts go to and what text sign-ups are
matched on, so it is stored in E.164. It is PII: the event row says what kind
of change happened, never the number.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Iterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.core.permissions import require_write_access
from app.main import app
from app.models.applicants.applicant import Applicant
from app.models.applicants.applicant_event import ApplicantEvent
from app.models.organization.organization_member import OrgRole
from app.schemas.applicants.applicant_contact_phone_request import (
    ApplicantContactPhoneRequest,
)
from app.schemas.applicants.applicant_detail_response import ApplicantDetailResponse
from app.services.applicants import applicant_contact_service


class TestRequest:
    @pytest.mark.parametrize(
        ("typed", "stored"),
        [
            ("(713) 555-0100", "+17135550100"),
            ("713.555.0100", "+17135550100"),
            ("+1 713 555 0100", "+17135550100"),
            ("+44 20 7946 0958", "+442079460958"),
        ],
    )
    def test_stores_e164(self, typed: str, stored: str) -> None:
        assert ApplicantContactPhoneRequest(contact_phone=typed).contact_phone == stored

    @pytest.mark.parametrize("value", [None, "", "   "])
    def test_blank_means_remove(self, value: str | None) -> None:
        assert ApplicantContactPhoneRequest(contact_phone=value).contact_phone is None

    @pytest.mark.parametrize("value", ["555-0100", "not a number", "+12"])
    def test_rejects_what_isnt_a_number(self, value: str) -> None:
        with pytest.raises(ValidationError):
            ApplicantContactPhoneRequest(contact_phone=value)

    def test_rejects_stray_fields(self) -> None:
        with pytest.raises(ValidationError):
            ApplicantContactPhoneRequest.model_validate(
                {"contact_phone": "7135550100", "legal_name": "x"},
            )


def _fake_uow(session: AsyncSession):
    @asynccontextmanager
    async def _uow():
        yield session
    return _uow


async def _change(db: AsyncSession, applicant: Applicant, phone: str | None, *, org=None) -> None:
    with (
        patch.object(applicant_contact_service, "unit_of_work", _fake_uow(db)),
        patch.object(applicant_contact_service.applicant_service, "get_applicant", new=AsyncMock()),
    ):
        await applicant_contact_service.update_contact_phone(
            organization_id=org or applicant.organization_id,
            user_id=applicant.user_id,
            applicant_id=applicant.id,
            contact_phone=phone,
        )


async def _events(db: AsyncSession, applicant: Applicant) -> list[ApplicantEvent]:
    rows = await db.execute(
        select(ApplicantEvent).where(
            ApplicantEvent.applicant_id == applicant.id,
            ApplicantEvent.event_type == "contact_phone_changed",
        ),
    )
    return list(rows.scalars())


async def _applicant(db: AsyncSession, phone: str | None) -> Applicant:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=uuid.uuid4(), user_id=uuid.uuid4(),
        stage="lease_signed", contact_phone=phone,
    )
    db.add(applicant)
    await db.flush()
    return applicant


class TestService:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("before", "after", "change"),
        [
            (None, "+17135550100", "added"),
            ("(713) 555-0199", "+17135550100", "changed"),
            ("+17135550199", None, "removed"),
        ],
    )
    async def test_saves_and_records_the_kind_of_change_without_the_number(
        self, db: AsyncSession, before: str | None, after: str | None, change: str,
    ) -> None:
        applicant = await _applicant(db, before)

        await _change(db, applicant, after)

        await db.refresh(applicant)
        assert applicant.contact_phone == after
        events = await _events(db, applicant)
        assert [e.payload for e in events] == [{"change": change}]
        assert events[0].actor == "host"
        assert "555" not in str(events[0].payload)

    @pytest.mark.asyncio
    async def test_the_same_number_typed_another_way_is_no_change(self, db: AsyncSession) -> None:
        applicant = await _applicant(db, "(713) 555-0100")

        await _change(db, applicant, "+17135550100")

        await db.refresh(applicant)
        assert applicant.contact_phone == "(713) 555-0100"
        assert await _events(db, applicant) == []

    @pytest.mark.asyncio
    async def test_refuses_another_tenant(self, db: AsyncSession) -> None:
        applicant = await _applicant(db, None)

        with pytest.raises(LookupError):
            await _change(db, applicant, "+17135550100", org=uuid.uuid4())

        await db.refresh(applicant)
        assert applicant.contact_phone is None
        assert await _events(db, applicant) == []


@pytest.fixture
def client() -> Iterator[TestClient]:
    ctx = RequestContext(organization_id=uuid.uuid4(), user_id=uuid.uuid4(), org_role=OrgRole.OWNER)
    app.dependency_overrides[require_write_access] = lambda: ctx
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _detail() -> ApplicantDetailResponse:
    now = _dt.datetime.now(_dt.UTC)
    return ApplicantDetailResponse(
        id=uuid.uuid4(), organization_id=uuid.uuid4(), user_id=uuid.uuid4(),
        inquiry_id=None, legal_name="Ann", stage="lead", contract_start=None,
        contract_end=None, has_contact_email=False, created_at=now, updated_at=now,
    )


class TestRoute:
    def test_passes_the_e164_number_to_the_service(self, client: TestClient) -> None:
        with patch(
            "app.api.applicants.applicant_contact_service.update_contact_phone",
            new=AsyncMock(return_value=_detail()),
        ) as svc:
            resp = client.patch(
                f"/applicants/{uuid.uuid4()}/contact-phone", json={"contact_phone": "(713) 555-0100"},
            )

        assert resp.status_code == 200
        assert svc.await_args.kwargs["contact_phone"] == "+17135550100"

    def test_unknown_applicant_is_404(self, client: TestClient) -> None:
        with patch(
            "app.api.applicants.applicant_contact_service.update_contact_phone",
            new=AsyncMock(side_effect=LookupError()),
        ):
            resp = client.patch(f"/applicants/{uuid.uuid4()}/contact-phone", json={"contact_phone": None})

        assert resp.status_code == 404

    def test_invalid_number_is_422(self, client: TestClient) -> None:
        resp = client.patch(f"/applicants/{uuid.uuid4()}/contact-phone", json={"contact_phone": "nope"})
        assert resp.status_code == 422

    def test_requires_write_access(self) -> None:
        app.dependency_overrides.clear()
        resp = TestClient(app).patch(f"/applicants/{uuid.uuid4()}/contact-phone", json={"contact_phone": None})
        assert resp.status_code == 401

"""Hosts can add, change and remove a tenant's alternate email.

It's a second address for rent reminders and receipts, protected like the
contact email: encrypted, masked in the audit log, revealed only with the
other sensitive data, and never written to the history. The two addresses
must differ.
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
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.applicant_constants import (
    SAME_AS_ALTERNATE_EMAIL_MESSAGE,
    SAME_AS_CONTACT_EMAIL_MESSAGE,
)
from app.core.context import RequestContext
from app.core.email_addresses import distinct_email_addresses, same_email_address
from app.core.permissions import require_write_access
from app.main import app
from app.models.applicants.applicant import Applicant
from app.models.applicants.applicant_event import ApplicantEvent
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrgRole
from app.models.system.audit_log import AuditLog
from app.models.user.user import User
from app.schemas.applicants.applicant_alternate_email_request import (
    ApplicantAlternateEmailRequest,
)
from app.schemas.applicants.applicant_detail_response import ApplicantDetailResponse
from app.services.applicants import applicant_contact_service
from app.services.applicants.duplicate_contact_email_error import DuplicateContactEmailError

_SERVICE_PATH = "app.api.applicants.applicant_contact_service.update_alternate_contact_email"


class TestSameAddress:
    def test_case_and_spaces_dont_make_a_second_address(self) -> None:
        assert same_email_address(" Ann@Example.com", "ann@example.com ")
        assert distinct_email_addresses("Ann@Example.com", " ann@example.com") == ("Ann@Example.com",)

    def test_blanks_are_not_addresses(self) -> None:
        assert not same_email_address(None, None)
        assert not same_email_address("", " ")
        assert distinct_email_addresses(None, "  ", "b@example.com") == ("b@example.com",)


class TestRequest:
    def test_trims_a_valid_address(self) -> None:
        req = ApplicantAlternateEmailRequest(alternate_contact_email="  ann@example.com ")
        assert req.alternate_contact_email == "ann@example.com"

    @pytest.mark.parametrize("value", [None, "", "   "])
    def test_blank_means_remove(self, value: str | None) -> None:
        assert ApplicantAlternateEmailRequest(alternate_contact_email=value).alternate_contact_email is None

    @pytest.mark.parametrize("value", ["not-an-email", "a@", "@b.com", f"{'a' * 250}@example.com"])
    def test_rejects_what_the_contact_email_rejects(self, value: str) -> None:
        with pytest.raises(ValidationError):
            ApplicantAlternateEmailRequest(alternate_contact_email=value)

    def test_rejects_stray_fields(self) -> None:
        with pytest.raises(ValidationError):
            ApplicantAlternateEmailRequest.model_validate(
                {"alternate_contact_email": "a@example.com", "contact_email": "b@example.com"},
            )


def _fake_uow(session: AsyncSession):
    @asynccontextmanager
    async def _uow():
        yield session
    return _uow


async def _change(
    db: AsyncSession, applicant: Applicant, email: str | None, *,
    field: str = "alternate_contact_email", org: uuid.UUID | None = None,
    user: uuid.UUID | None = None,
) -> None:
    update = (
        applicant_contact_service.update_alternate_contact_email
        if field == "alternate_contact_email"
        else applicant_contact_service.update_contact_email
    )
    with (
        patch.object(applicant_contact_service, "unit_of_work", _fake_uow(db)),
        patch.object(applicant_contact_service.applicant_service, "get_applicant", new=AsyncMock()),
    ):
        await update(
            organization_id=org or applicant.organization_id,
            user_id=user or applicant.user_id,
            applicant_id=applicant.id,
            **{field: email},
        )


async def _events(db: AsyncSession, applicant: Applicant) -> list[ApplicantEvent]:
    rows = await db.execute(
        select(ApplicantEvent).where(ApplicantEvent.applicant_id == applicant.id),
    )
    return list(rows.scalars())


async def _applicant(
    db: AsyncSession, *, email: str | None = "main@example.com", alternate: str | None = None,
) -> Applicant:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=uuid.uuid4(), user_id=uuid.uuid4(),
        stage="lease_signed", contact_email=email, alternate_contact_email=alternate,
    )
    db.add(applicant)
    await db.flush()
    return applicant


class TestService:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("before", "after", "change"),
        [
            (None, "new@example.com", "added"),
            ("old@example.com", "new@example.com", "changed"),
            ("old@example.com", None, "removed"),
        ],
    )
    async def test_saves_it_and_records_the_kind_of_change_without_the_address(
        self, db: AsyncSession, before: str | None, after: str | None, change: str,
    ) -> None:
        applicant = await _applicant(db, alternate=before)

        await _change(db, applicant, after)

        await db.refresh(applicant)
        assert (applicant.contact_email, applicant.alternate_contact_email) == ("main@example.com", after)
        [event] = await _events(db, applicant)
        assert (event.event_type, event.payload, event.actor) == (
            "alternate_contact_email_changed", {"change": change}, "host",
        )

    @pytest.mark.asyncio
    async def test_is_encrypted_at_rest(self, db: AsyncSession) -> None:
        applicant = await _applicant(db)

        await _change(db, applicant, "second@example.com")

        stored = (await db.execute(
            text("SELECT alternate_contact_email FROM applicants WHERE alternate_contact_email IS NOT NULL"),
        )).scalar_one()
        assert "second@example.com" not in stored

    @pytest.mark.asyncio
    async def test_saving_what_is_there_records_nothing(self, db: AsyncSession) -> None:
        applicant = await _applicant(db, alternate="second@example.com")

        await _change(db, applicant, "second@example.com")

        assert await _events(db, applicant) == []

    @pytest.mark.asyncio
    async def test_a_tenant_may_have_only_an_alternate(self, db: AsyncSession) -> None:
        applicant = await _applicant(db, email=None)

        await _change(db, applicant, "second@example.com")

        await db.refresh(applicant)
        assert applicant.alternate_contact_email == "second@example.com"

    @pytest.mark.asyncio
    @pytest.mark.parametrize("typed", ["main@example.com", "MAIN@Example.com"])
    async def test_refuses_the_contact_email_again(self, db: AsyncSession, typed: str) -> None:
        applicant = await _applicant(db)

        with pytest.raises(DuplicateContactEmailError, match=SAME_AS_CONTACT_EMAIL_MESSAGE):
            await _change(db, applicant, typed)

        await db.refresh(applicant)
        assert applicant.alternate_contact_email is None
        assert await _events(db, applicant) == []

    @pytest.mark.asyncio
    async def test_the_contact_email_cant_become_the_alternate(self, db: AsyncSession) -> None:
        applicant = await _applicant(db, alternate="second@example.com")

        with pytest.raises(DuplicateContactEmailError, match=SAME_AS_ALTERNATE_EMAIL_MESSAGE):
            await _change(db, applicant, "Second@example.com", field="contact_email")

        await db.refresh(applicant)
        assert applicant.contact_email == "main@example.com"

    @pytest.mark.asyncio
    @pytest.mark.parametrize("scope", ["org", "user"])
    async def test_refuses_another_tenant(self, db: AsyncSession, scope: str) -> None:
        applicant = await _applicant(db)

        with pytest.raises(LookupError):
            await _change(db, applicant, "x@example.com", **{scope: uuid.uuid4()})

        await db.refresh(applicant)
        assert applicant.alternate_contact_email is None
        assert await _events(db, applicant) == []


class TestAuditMasking:
    @pytest.mark.asyncio
    @pytest.mark.usefixtures("audit_listeners")
    async def test_the_audit_log_never_holds_the_address(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        applicant = Applicant(
            id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
            stage="lead", alternate_contact_email="second@example.com",
        )
        db.add(applicant)
        await db.commit()

        [row] = (await db.execute(
            select(AuditLog).where(
                AuditLog.record_id == str(applicant.id),
                AuditLog.field_name == "alternate_contact_email",
            ),
        )).scalars().all()
        assert row.new_value == "***"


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
        contract_end=None, has_contact_email=True, created_at=now, updated_at=now,
    )


def _url() -> str:
    return f"/applicants/{uuid.uuid4()}/alternate-contact-email"


class TestRoute:
    def test_passes_the_cleaned_address_to_the_service(self, client: TestClient) -> None:
        with patch(_SERVICE_PATH, new=AsyncMock(return_value=_detail())) as svc:
            resp = client.patch(_url(), json={"alternate_contact_email": " a@example.com "})

        assert resp.status_code == 200
        assert svc.await_args.kwargs["alternate_contact_email"] == "a@example.com"

    @pytest.mark.parametrize(
        ("error", "status"),
        [(LookupError(), 404), (DuplicateContactEmailError(SAME_AS_CONTACT_EMAIL_MESSAGE), 409)],
    )
    def test_refusals(self, client: TestClient, error: Exception, status: int) -> None:
        with patch(_SERVICE_PATH, new=AsyncMock(side_effect=error)):
            resp = client.patch(_url(), json={"alternate_contact_email": "a@example.com"})

        assert resp.status_code == status

    def test_a_duplicate_contact_email_is_409_too(self, client: TestClient) -> None:
        with patch(
            "app.api.applicants.applicant_contact_service.update_contact_email",
            new=AsyncMock(side_effect=DuplicateContactEmailError(SAME_AS_ALTERNATE_EMAIL_MESSAGE)),
        ):
            resp = client.patch(f"/applicants/{uuid.uuid4()}/contact-email", json={"contact_email": "a@example.com"})

        assert (resp.status_code, resp.json()["detail"]) == (409, SAME_AS_ALTERNATE_EMAIL_MESSAGE)

    def test_invalid_address_is_422(self, client: TestClient) -> None:
        assert client.patch(_url(), json={"alternate_contact_email": "nope"}).status_code == 422

    def test_requires_write_access(self) -> None:
        app.dependency_overrides.clear()
        resp = TestClient(app).patch(_url(), json={"alternate_contact_email": None})
        assert resp.status_code == 401

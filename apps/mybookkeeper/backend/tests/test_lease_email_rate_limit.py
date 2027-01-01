"""Emailing a lease to its tenant is limited per lease and per user.

Covers both sends: ``POST /signed-leases/{id}/email-tenant`` and the addendum
``POST /signed-leases/{id}/extend`` sends with ``email_tenant``. They share one
allowance, a refused send queues nothing, and a refused extension extends nothing.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Iterator
from contextlib import ExitStack
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.context import RequestContext
from app.core.lease_email_limit_constants import (
    LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR,
    LEASE_EMAIL_PER_LEASE_WINDOW_SECONDS,
    LEASE_EMAIL_PER_USER_MAX_PER_HOUR,
    LEASE_EMAIL_PER_USER_WINDOW_SECONDS,
    LEASE_EMAIL_RATE_LIMITED,
)
from app.core.permissions import require_write_access
from app.core.rate_limit import lease_email_per_lease_limiter, lease_email_per_user_limiter
from app.main import app
from app.models.organization.organization_member import OrgRole
from app.services.leases import lease_email_service, lease_extension_service
from tests.signed_lease_stub import stub_signed_lease

_ADDENDUM_ID = uuid.uuid4()


@pytest.fixture(autouse=True)
def _fresh_allowance() -> Iterator[None]:
    lease_email_per_lease_limiter.reset()
    lease_email_per_user_limiter.reset()
    yield
    lease_email_per_lease_limiter.reset()
    lease_email_per_user_limiter.reset()


class _Sends:
    """The app signed in as one user, with every send and extension mocked."""

    def __init__(self, stack: ExitStack, user_id: uuid.UUID) -> None:
        self.user_id = user_id
        ctx = RequestContext(organization_id=uuid.uuid4(), user_id=user_id, org_role=OrgRole.OWNER)
        app.dependency_overrides[require_write_access] = lambda: ctx
        stack.callback(app.dependency_overrides.pop, require_write_access, None)
        self.can_email = stack.enter_context(patch(
            "app.api.lease_email_guard.lease_email_service.assert_can_email_tenant", new_callable=AsyncMock,
        ))
        self.send_lease = stack.enter_context(patch("app.api.signed_leases.send_lease_to_tenant", new_callable=AsyncMock))
        self.send_addendum = stack.enter_context(
            patch("app.api.signed_leases.send_extension_addendum_to_tenant", new_callable=AsyncMock),
        )
        self.extend = stack.enter_context(patch(
            "app.api.signed_leases.lease_extension_service.extend_lease",
            new_callable=AsyncMock,
            return_value=(stub_signed_lease(uuid.uuid4(), _dt.date(2027, 6, 30)), _ADDENDUM_ID),
        ))
        self.generate = stack.enter_context(patch(
            "app.api.signed_leases.signed_lease_service.generate_lease",
            new_callable=AsyncMock,
            side_effect=lambda **kw: (stub_signed_lease(kw["lease_id"], _dt.date(2027, 6, 30)), True),
        ))
        self.client = TestClient(app)

    def generate_first_time(self, lease_id: uuid.UUID) -> httpx.Response:
        return self.client.post(f"/signed-leases/{lease_id}/generate", json={"today": _dt.datetime.now(_dt.UTC).date().isoformat()})

    def email(self, lease_id: uuid.UUID) -> int:
        return self.client.post(f"/signed-leases/{lease_id}/email-tenant").status_code

    def extend_lease(self, lease_id: uuid.UUID, *, email_tenant: bool = True) -> httpx.Response:
        return self.client.post(
            f"/signed-leases/{lease_id}/extend",
            json={"new_ends_on": "2027-06-30", "email_tenant": email_tenant},
        )


@pytest.fixture()
def sends() -> Iterator[_Sends]:
    with ExitStack() as stack:
        yield _Sends(stack, uuid.uuid4())


def _spend_lease_allowance(sends: _Sends, lease_id: uuid.UUID) -> None:
    for _ in range(LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR):
        assert sends.email(lease_id) == 202


def test_a_lease_past_its_allowance_is_refused_and_nothing_is_queued(sends: _Sends) -> None:
    lease_id = uuid.uuid4()
    _spend_lease_allowance(sends, lease_id)

    response = sends.client.post(f"/signed-leases/{lease_id}/email-tenant")

    assert response.status_code == 429
    detail = response.json()["detail"]
    assert detail["code"] == LEASE_EMAIL_RATE_LIMITED
    assert 0 < detail["retry_after_seconds"] <= LEASE_EMAIL_PER_LEASE_WINDOW_SECONDS
    assert response.headers["Retry-After"] == str(detail["retry_after_seconds"])
    assert sends.send_lease.await_count == LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR


def test_when_both_allowances_are_spent_the_longer_wait_is_given(sends: _Sends) -> None:
    now = [0.0]
    lease_id = uuid.uuid4()
    with patch("platform_shared.core.rate_limiter.time.monotonic", lambda: now[0]):
        for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR - LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR):
            assert sends.email(uuid.uuid4()) == 202
        now[0] = 1000.0
        _spend_lease_allowance(sends, lease_id)
        now[0] = 1500.0
        response = sends.client.post(f"/signed-leases/{lease_id}/email-tenant")

    # The user's allowance frees up at 3600 s, the lease's at 4600 s: the later one is when a send can go.
    assert response.status_code == 429
    assert response.json()["detail"]["retry_after_seconds"] == 1000 + LEASE_EMAIL_PER_LEASE_WINDOW_SECONDS - 1500


def test_another_lease_of_the_same_user_still_sends(sends: _Sends) -> None:
    _spend_lease_allowance(sends, uuid.uuid4())

    assert sends.email(uuid.uuid4()) == 202


def test_a_user_past_their_allowance_is_refused_on_a_fresh_lease(sends: _Sends) -> None:
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR):
        assert sends.email(uuid.uuid4()) == 202

    assert sends.email(uuid.uuid4()) == 429


def test_the_lease_allowance_holds_whoever_sends_it() -> None:
    lease_id = uuid.uuid4()
    with ExitStack() as stack:
        _spend_lease_allowance(_Sends(stack, uuid.uuid4()), lease_id)
    with ExitStack() as stack:
        # The per-lease budget is the lease's, whoever sends it.
        assert _Sends(stack, uuid.uuid4()).email(lease_id) == 429
    with ExitStack() as stack:
        assert _Sends(stack, uuid.uuid4()).email(uuid.uuid4()) == 202


def test_a_lease_the_caller_cannot_see_spends_nothing(sends: _Sends) -> None:
    """The limit runs after the lease lookup, so nobody can use up another workspace's lease allowance."""
    lease_id = uuid.uuid4()
    sends.can_email.side_effect = lease_email_service.LeaseNotFoundError("not yours")
    for _ in range(LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR + 1):
        assert sends.email(lease_id) == 404
        assert sends.extend_lease(lease_id).status_code == 404

    sends.can_email.side_effect = None
    assert sends.email(lease_id) == 202
    assert sends.extend.await_count == 0


def test_a_refused_check_spends_nothing(sends: _Sends) -> None:
    lease_id = uuid.uuid4()
    sends.can_email.side_effect = lease_email_service.ApplicantEmailMissingError("none")
    for _ in range(LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR + 1):
        assert sends.email(lease_id) == 422

    sends.can_email.side_effect = None
    assert sends.email(lease_id) == 202


def test_an_extension_that_would_email_past_the_allowance_extends_nothing(sends: _Sends) -> None:
    lease_id = uuid.uuid4()
    _spend_lease_allowance(sends, lease_id)

    response = sends.extend_lease(lease_id)

    assert response.status_code == 429
    assert response.json()["detail"]["code"] == LEASE_EMAIL_RATE_LIMITED
    assert sends.extend.await_count == 0
    assert sends.send_addendum.await_count == 0


def test_an_extension_without_email_is_not_limited(sends: _Sends) -> None:
    lease_id = uuid.uuid4()
    _spend_lease_allowance(sends, lease_id)

    assert sends.extend_lease(lease_id, email_tenant=False).status_code == 200
    assert sends.extend.await_count == 1


def test_an_extensions_email_counts_against_the_same_allowance(sends: _Sends) -> None:
    lease_id = uuid.uuid4()
    for _ in range(LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR):
        assert sends.extend_lease(lease_id).status_code == 200

    assert sends.email(lease_id) == 429
    assert sends.send_addendum.await_count == LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR


def test_an_extension_that_fails_spends_nothing(sends: _Sends) -> None:
    lease_id = uuid.uuid4()
    sends.extend.side_effect = lease_extension_service.NewEndDateNotAfterCurrentError("not after")
    for _ in range(LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR + 1):
        assert sends.extend_lease(lease_id).status_code == 409

    _spend_lease_allowance(sends, lease_id)


def test_the_automatic_first_generate_email_counts_against_the_user_allowance(sends: _Sends) -> None:
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR):
        response = sends.generate_first_time(uuid.uuid4())
        assert response.status_code == 200
        assert response.json()["auto_email_skipped_retry_after_seconds"] is None

    assert sends.send_lease.await_count == LEASE_EMAIL_PER_USER_MAX_PER_HOUR
    assert sends.email(uuid.uuid4()) == 429


def test_past_the_allowance_the_lease_is_generated_and_the_email_skipped(
    sends: _Sends, caplog: pytest.LogCaptureFixture,
) -> None:
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR):
        assert sends.generate_first_time(uuid.uuid4()).status_code == 200
    lease_id = uuid.uuid4()

    with caplog.at_level("WARNING", logger="app.api.lease_email_guard"):
        response = sends.generate_first_time(lease_id)

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == str(lease_id)
    assert 0 < body["auto_email_skipped_retry_after_seconds"] <= LEASE_EMAIL_PER_USER_WINDOW_SECONDS
    assert sends.send_lease.await_count == LEASE_EMAIL_PER_USER_MAX_PER_HOUR
    assert sends.generate.await_count == LEASE_EMAIL_PER_USER_MAX_PER_HOUR + 1
    skipped = [r for r in caplog.records if "Automatic lease email skipped" in r.getMessage()]
    assert len(skipped) == 1
    assert str(lease_id) in skipped[0].getMessage()


def test_manual_sends_spend_the_allowance_the_automatic_email_needs(sends: _Sends) -> None:
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR):
        assert sends.email(uuid.uuid4()) == 202

    body = sends.generate_first_time(uuid.uuid4()).json()

    assert body["auto_email_skipped_retry_after_seconds"] is not None
    assert sends.send_lease.await_count == LEASE_EMAIL_PER_USER_MAX_PER_HOUR


def test_a_skipped_automatic_email_spends_nothing(sends: _Sends) -> None:
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR):
        assert sends.email(uuid.uuid4()) == 202
    with patch.object(lease_email_per_user_limiter, "try_acquire") as acquire:
        for _ in range(3):
            assert sends.generate_first_time(uuid.uuid4()).json()["auto_email_skipped_retry_after_seconds"] is not None
    acquire.assert_not_called()


def test_a_regenerate_is_never_counted(sends: _Sends) -> None:
    sends.generate.side_effect = lambda **kw: (stub_signed_lease(kw["lease_id"], _dt.date(2027, 6, 30)), False)
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR + 1):
        response = sends.generate_first_time(uuid.uuid4())
        assert response.json()["auto_email_skipped_retry_after_seconds"] is None

    assert sends.send_lease.await_count == 0
    assert sends.email(uuid.uuid4()) == 202


def test_another_users_allowance_is_untouched(sends: _Sends) -> None:
    for _ in range(LEASE_EMAIL_PER_USER_MAX_PER_HOUR):
        assert sends.generate_first_time(uuid.uuid4()).status_code == 200
    with ExitStack() as stack:
        other = _Sends(stack, uuid.uuid4())
        assert other.generate_first_time(uuid.uuid4()).json()["auto_email_skipped_retry_after_seconds"] is None

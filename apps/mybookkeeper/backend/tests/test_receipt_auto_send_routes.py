"""GET/PUT /rent-receipts/auto-send: anyone in the workspace reads the setting, only owners and admins change it."""
from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.core.context import RequestContext
from app.core.permissions import current_org_member
from app.main import app
from app.models.organization.organization_member import OrgRole

URL = "/rent-receipts/auto-send"


@pytest.fixture()
def client():
    return TestClient(app, raise_server_exceptions=True)


def _as(role: OrgRole, org_id: uuid.UUID) -> None:
    ctx = RequestContext(organization_id=org_id, user_id=uuid.uuid4(), org_role=role)
    app.dependency_overrides[current_org_member] = lambda: ctx


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()


@pytest.mark.parametrize("role", [OrgRole.OWNER, OrgRole.ADMIN, OrgRole.USER, OrgRole.VIEWER])
def test_every_member_can_read_the_setting(client, role: OrgRole) -> None:
    _as(role, uuid.uuid4())
    with patch(
        "app.services.leases.receipt_auto_send_settings_service.is_enabled",
        new_callable=AsyncMock, return_value=True,
    ):
        response = client.get(URL)

    assert response.status_code == 200
    assert response.json() == {"enabled": True}


@pytest.mark.parametrize("role", [OrgRole.OWNER, OrgRole.ADMIN])
@pytest.mark.parametrize("enabled", [True, False])
def test_owners_and_admins_change_it_for_their_own_organization(client, role: OrgRole, enabled: bool) -> None:
    org_id = uuid.uuid4()
    _as(role, org_id)
    with patch(
        "app.services.leases.receipt_auto_send_settings_service.set_enabled",
        new_callable=AsyncMock, return_value=enabled,
    ) as set_enabled:
        response = client.put(URL, json={"enabled": enabled})

    assert response.status_code == 200
    assert response.json() == {"enabled": enabled}
    set_enabled.assert_awaited_once_with(organization_id=org_id, enabled=enabled)


@pytest.mark.parametrize("role", [OrgRole.USER, OrgRole.VIEWER])
def test_other_members_cannot_change_it(client, role: OrgRole) -> None:
    _as(role, uuid.uuid4())
    with patch(
        "app.services.leases.receipt_auto_send_settings_service.set_enabled", new_callable=AsyncMock,
    ) as set_enabled:
        response = client.put(URL, json={"enabled": True})

    assert response.status_code == 403
    set_enabled.assert_not_awaited()


def test_the_body_must_say_on_or_off(client) -> None:
    _as(OrgRole.OWNER, uuid.uuid4())

    assert client.put(URL, json={}).status_code == 422

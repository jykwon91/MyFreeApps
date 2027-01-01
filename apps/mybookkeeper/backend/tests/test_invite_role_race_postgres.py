"""An invite and the removal of its sender happening at the same time never leave an open invite behind.

Needs row locks, so it is skipped without ``MBK_TEST_POSTGRES_URL``.
"""
import asyncio
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from platform_shared.testing.audit_erasure import TEST_ACCOUNT_PASSWORD_HASH
from sqlalchemy import delete, select

from app.models.organization.organization_invite import OrganizationInvite
from app.models.organization.organization_member import OrganizationMember
from app.models.user.user import User
from app.services.organization import organization_service
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    open_workspace,
    requires_postgres,
)

pytestmark = [requires_postgres, pytest.mark.asyncio]


@pytest_asyncio.fixture()
async def workspace(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        async with ws.sessions.begin() as db:
            db.add(OrganizationMember(organization_id=ws.org_id, user_id=ws.user_id, org_role="owner"))
        monkeypatch.setattr(organization_service, "unit_of_work", ws.sessions.begin)
        yield ws


@pytest_asyncio.fixture()
async def admin_id(workspace: Workspace) -> AsyncIterator[uuid.UUID]:
    user_id = uuid.uuid4()
    async with workspace.sessions.begin() as db:
        db.add(User(
            id=user_id, email=f"pg-{user_id.hex[:8]}@example.com", hashed_password=TEST_ACCOUNT_PASSWORD_HASH,
            is_active=True, is_superuser=False, is_verified=True, totp_enabled=False,
        ))
        await db.flush()
        db.add(OrganizationMember(organization_id=workspace.org_id, user_id=user_id, org_role="admin"))
    yield user_id
    async with workspace.sessions.begin() as db:
        await db.execute(delete(User).where(User.id == user_id))


async def test_a_removal_during_an_invite_waits_for_it_and_cancels_it(
    workspace: Workspace, admin_id: uuid.UUID, monkeypatch: pytest.MonkeyPatch,
) -> None:
    removal: list[asyncio.Task[None]] = []

    async def removed_while_the_email_sends(**_kwargs: object) -> bool:
        removal.append(asyncio.create_task(
            organization_service.remove_member(workspace.org_id, admin_id, workspace.user_id),
        ))
        finished, _ = await asyncio.wait(removal, timeout=0.5)
        assert not finished, "the removal went ahead without this invite"
        return True

    monkeypatch.setattr(organization_service, "send_invite_email", removed_while_the_email_sends)

    await organization_service.create_invite(workspace.org_id, "other@example.com", "admin", admin_id)
    await removal[0]

    async with workspace.sessions() as db:
        left = await db.scalars(select(OrganizationInvite).where(OrganizationInvite.organization_id == workspace.org_id))
        assert left.all() == []

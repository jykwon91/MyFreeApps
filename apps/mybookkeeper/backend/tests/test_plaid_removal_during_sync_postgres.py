"""A bank connection removed while it is syncing waits for the sync instead of deadlocking with it.

A sync locks the connection, then its accounts. Needs row locks, so it is
skipped without ``MBK_TEST_POSTGRES_URL``.
"""
import asyncio
import uuid
from collections.abc import AsyncIterator
from unittest.mock import AsyncMock

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.financial_accounts.financial_account import FinancialAccount
from app.models.integrations.plaid_item import PlaidItem
from app.models.organization.organization_member import OrganizationMember
from app.repositories.plaid import plaid_item_repo
from app.services.plaid import plaid_client, plaid_item_service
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
        monkeypatch.setattr(plaid_item_service, "unit_of_work", ws.sessions.begin)
        monkeypatch.setattr(plaid_client, "remove_item", AsyncMock(return_value=None))
        yield ws


async def _a_connection(ws: Workspace) -> uuid.UUID:
    async with ws.sessions.begin() as db:
        item = PlaidItem(
            organization_id=ws.org_id, user_id=ws.user_id,
            plaid_item_id=f"item-{uuid.uuid4()}", institution_name="Chase",
        )
        item.access_token = "access-sandbox"
        db.add(item)
        await db.flush()
        db.add(FinancialAccount(
            organization_id=ws.org_id, user_id=ws.user_id, name="Checking", account_type="checking",
            plaid_item_id=item.id, plaid_account_id="acc-1", default_transaction_scope="personal",
        ))
        return item.id


async def _member_loses_access(ws: Workspace, _item_id: uuid.UUID) -> None:
    async with ws.sessions.begin() as db:
        await plaid_item_service.forget_connections_of_member(
            db, user_id=ws.user_id, organization_id=ws.org_id,
        )


async def _person_disconnects(ws: Workspace, item_id: uuid.UUID) -> None:
    await plaid_item_service.disconnect(item_id=item_id, user_id=ws.user_id, organization_id=ws.org_id)


@pytest.mark.parametrize("remove", [_member_loses_access, _person_disconnects])
async def test_a_removal_waits_for_the_sync_and_then_goes_through(workspace: Workspace, remove) -> None:  # noqa: ANN001
    item_id = await _a_connection(workspace)

    async with workspace.sessions.begin() as sync:
        await plaid_item_repo.lock(sync, item_id)
        removal = asyncio.create_task(remove(workspace, item_id))
        finished, _ = await asyncio.wait([removal], timeout=0.5)
        assert not finished
        account = (await sync.scalars(
            select(FinancialAccount).where(FinancialAccount.plaid_item_id == item_id),
        )).one()
        account.mask = "4321"
        await sync.flush()
    await removal

    async with workspace.sessions() as db:
        assert await db.get(PlaidItem, item_id) is None
        account = (await db.scalars(
            select(FinancialAccount).where(FinancialAccount.organization_id == workspace.org_id),
        )).one()
        assert (account.plaid_item_id, account.mask) == (None, "4321")


async def test_someone_let_back_in_while_the_daily_job_waits_for_a_sync_keeps_their_bank(workspace: Workspace) -> None:
    """The workspace's user starts with no membership, so the job sets out to drop their connection."""
    item_id = await _a_connection(workspace)

    async with workspace.sessions.begin() as sync:
        await plaid_item_repo.lock(sync, item_id)
        job = asyncio.create_task(plaid_item_service.forget_connections_without_access())
        finished, _ = await asyncio.wait([job], timeout=0.5)
        assert not finished
        async with workspace.sessions.begin() as db:
            db.add(OrganizationMember(
                organization_id=workspace.org_id, user_id=workspace.user_id, org_role="user",
            ))

    assert await job == 0
    plaid_client.remove_item.assert_not_awaited()  # type: ignore[attr-defined]
    async with workspace.sessions() as db:
        assert await db.get(PlaidItem, item_id) is not None

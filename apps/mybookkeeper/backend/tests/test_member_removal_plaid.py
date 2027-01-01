"""Bank connections end with the access behind them.

Removing or demoting to viewer the member who connected a bank removes that
connection here and at Plaid; deleting the workspace removes every connection
at Plaid. The accounts and their history stay with the workspace.
"""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.financial_accounts.financial_account import FinancialAccount
from app.models.integrations.plaid_item import PlaidItem
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.repositories import organization_repo
from app.schemas.plaid.plaid_account_selection import PlaidAccountSelection
from app.schemas.plaid.plaid_item_create_request import PlaidItemCreateRequest
from app.schemas.plaid.wire.plaid_wire_account import PlaidWireAccount
from app.schemas.plaid.wire.plaid_wire_balances import PlaidWireBalances
from app.schemas.plaid.wire.plaid_wire_exchange_response import PlaidWireExchangeResponse
from app.services.organization import organization_service
from app.services.plaid import plaid_client, plaid_item_service, plaid_sync_service
from app.services.plaid.invalid_plaid_connection_error import InvalidPlaidConnectionError
from app.services.plaid.plaid_api_error import PlaidApiError

pytestmark = pytest.mark.asyncio


@pytest.fixture(autouse=True)
def _same_session(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    @asynccontextmanager
    async def _on() -> AsyncIterator[AsyncSession]:
        yield db
        await db.flush()

    monkeypatch.setattr(organization_service, "unit_of_work", _on)
    monkeypatch.setattr(plaid_item_service, "unit_of_work", _on)


@pytest.fixture(autouse=True)
def removed_at_plaid() -> Iterator[AsyncMock]:
    """Plaid, where each access token is its own connection with one account."""
    async def exchange(public_token: str) -> PlaidWireExchangeResponse:
        return PlaidWireExchangeResponse(
            access_token=SecretStr(f"access-{public_token}"), item_id=f"item-{public_token}",
        )

    async def accounts(access_token: str) -> list[PlaidWireAccount]:
        return [PlaidWireAccount(
            account_id=f"acc-{access_token}", name="Checking", mask="4321", type="depository",
            subtype="checking", balances=PlaidWireBalances(iso_currency_code="USD"),
        )]

    remove = AsyncMock(return_value=None)
    with (
        patch.object(plaid_client, "exchange_public_token", exchange),
        patch.object(plaid_client, "get_accounts", accounts),
        patch.object(plaid_client, "remove_item", remove),
    ):
        yield remove


@pytest_asyncio.fixture()
async def member(db: AsyncSession, test_user: User, test_org: Organization) -> User:
    user = User(
        id=uuid.uuid4(), email="bank-member@example.com", hashed_password="fakehash",
        is_active=True, is_superuser=False, is_verified=True,
    )
    db.add(user)
    await db.flush()
    invite = await organization_repo.create_invite(db, test_org.id, user.email, "admin", test_user.id)
    await organization_repo.accept_invite(db, invite, user.id)
    await db.flush()
    return user


async def _connect(org: Organization, user: User, bank: str) -> None:
    await plaid_item_service.connect(
        user_id=user.id,
        organization_id=org.id,
        payload=PlaidItemCreateRequest(
            public_token=bank, institution_id="ins_3", institution_name=bank,
            accounts=[PlaidAccountSelection(plaid_account_id=f"acc-access-{bank}")],
        ),
    )


async def _connected_banks(db: AsyncSession) -> list[str | None]:
    return sorted((await db.scalars(select(PlaidItem.institution_name))).all())


@pytest.mark.parametrize("change", ["removed", "made_viewer"])
async def test_a_member_who_loses_write_access_takes_their_bank_connection_with_them(
    db: AsyncSession, test_user: User, test_org: Organization, member: User,
    removed_at_plaid: AsyncMock, change: str,
) -> None:
    await _connect(test_org, member, "theirs")
    await _connect(test_org, test_user, "owners")

    if change == "removed":
        await organization_service.remove_member(test_org.id, member.id, test_user.id)
    else:
        await organization_service.update_member_role(test_org.id, member.id, "viewer", test_user.id)

    assert await _connected_banks(db) == ["owners"]
    removed_at_plaid.assert_awaited_once_with("access-theirs")
    links = dict((await db.execute(
        select(FinancialAccount.institution_name, FinancialAccount.plaid_account_id),
    )).tuples().all())
    assert links == {"theirs": None, "owners": "acc-access-owners"}


async def test_a_member_who_can_still_write_keeps_their_bank(
    db: AsyncSession, test_user: User, test_org: Organization, member: User, removed_at_plaid: AsyncMock,
) -> None:
    await _connect(test_org, member, "theirs")

    await organization_service.update_member_role(test_org.id, member.id, "user", test_user.id)

    assert await _connected_banks(db) == ["theirs"]
    removed_at_plaid.assert_not_awaited()


async def test_deleting_a_workspace_removes_its_connections_at_plaid(
    test_user: User, test_org: Organization, member: User, removed_at_plaid: AsyncMock,
) -> None:
    await _connect(test_org, member, "theirs")
    await _connect(test_org, test_user, "owners")

    await organization_service.delete_organization(test_org.id, test_user.id)

    assert sorted(call.args[0] for call in removed_at_plaid.await_args_list) == ["access-owners", "access-theirs"]


async def test_a_connect_finishing_after_the_member_was_removed_saves_nothing(
    db: AsyncSession, test_user: User, test_org: Organization, member: User, removed_at_plaid: AsyncMock,
) -> None:
    await organization_service.remove_member(test_org.id, member.id, test_user.id)

    with pytest.raises(InvalidPlaidConnectionError):
        await _connect(test_org, member, "late")

    assert await _connected_banks(db) == []
    removed_at_plaid.assert_awaited_once_with("access-late")


async def _lose_access(db: AsyncSession, org: Organization, user: User, change: str) -> None:
    """Only the membership changes, as it did before that ended the connection too."""
    membership = await organization_repo.get_member(db, org.id, user.id)
    assert membership is not None
    if change == "removed":
        await organization_repo.remove_member(db, membership)
    else:
        await organization_repo.update_member_role(db, membership, "viewer")


@pytest.mark.parametrize("status", ["active", "login_required"])
@pytest.mark.parametrize("change", ["removed", "made_viewer"])
async def test_the_daily_job_drops_connections_left_by_people_who_lost_access_earlier(
    db: AsyncSession, test_user: User, test_org: Organization, member: User,
    removed_at_plaid: AsyncMock, monkeypatch: pytest.MonkeyPatch, change: str, status: str,
) -> None:
    await _connect(test_org, member, "theirs")
    await _connect(test_org, test_user, "owners")
    theirs = (await db.scalars(select(PlaidItem).where(PlaidItem.institution_name == "theirs"))).one()
    theirs.status = status
    await _lose_access(db, test_org, member, change)
    sync = AsyncMock()
    monkeypatch.setattr(plaid_sync_service, "unit_of_work", plaid_item_service.unit_of_work)
    monkeypatch.setattr(plaid_sync_service, "sync_item_in_background", sync)

    assert await plaid_sync_service.sync_all_active() == 1

    assert await _connected_banks(db) == ["owners"]
    removed_at_plaid.assert_awaited_once_with("access-theirs")
    owners = (await db.scalars(select(PlaidItem))).one()
    sync.assert_awaited_once_with(owners.id)
    names = (await db.scalars(select(FinancialAccount.institution_name))).all()
    assert sorted(n or "" for n in names) == ["owners", "theirs"]


@pytest.mark.parametrize("role", ["admin", "user"])
async def test_the_daily_job_keeps_every_connection_whose_owner_can_still_write(
    db: AsyncSession, test_user: User, test_org: Organization, member: User,
    removed_at_plaid: AsyncMock, role: str,
) -> None:
    """Access is judged per workspace: being a viewer in one says nothing about the others."""
    membership = await organization_repo.get_member(db, test_org.id, member.id)
    assert membership is not None
    await organization_repo.update_member_role(db, membership, role)
    own_workspace = await organization_repo.create(db, "Their own", member.id)
    await organization_repo.accept_invite(
        db, await organization_repo.create_invite(db, own_workspace.id, test_user.email, "admin", member.id), test_user.id,
    )
    await _connect(test_org, test_user, "owner")
    await _connect(test_org, member, role)
    await _connect(own_workspace, member, "own")
    await _connect(own_workspace, test_user, "lost")
    await _lose_access(db, own_workspace, test_user, "made_viewer")

    assert await plaid_item_service.forget_connections_without_access() == 1

    assert await _connected_banks(db) == sorted(["owner", role, "own"])
    removed_at_plaid.assert_awaited_once_with("access-lost")


async def test_the_daily_job_keeps_a_connection_plaid_would_not_remove_and_tries_again(
    db: AsyncSession, test_org: Organization, member: User,
    removed_at_plaid: AsyncMock, caplog: pytest.LogCaptureFixture,
) -> None:
    """Its token is the only way to end it at Plaid, so the token must outlive a failed try."""
    await _connect(test_org, member, "down")
    await _connect(test_org, member, "up")
    await _lose_access(db, test_org, member, "removed")

    async def unreachable_for_one(access_token: str) -> None:
        if access_token == "access-down":
            raise PlaidApiError(
                endpoint="/item/remove", status_code=0, error_type="API_ERROR",
                error_code="NETWORK_ERROR", request_id=None,
            )

    removed_at_plaid.side_effect = unreachable_for_one
    await plaid_item_service.forget_connections_without_access()
    assert await _connected_banks(db) == ["down"]
    assert "item-down" in caplog.text

    removed_at_plaid.side_effect = None
    await plaid_item_service.forget_connections_without_access()
    assert await _connected_banks(db) == []


async def test_the_daily_job_drops_a_connection_whose_token_cannot_be_decrypted(
    db: AsyncSession, test_org: Organization, member: User,
    removed_at_plaid: AsyncMock, caplog: pytest.LogCaptureFixture,
) -> None:
    await _connect(test_org, member, "broken")
    (await db.scalars(select(PlaidItem))).one().access_token_encrypted = "written-with-another-key"
    await _lose_access(db, test_org, member, "removed")

    assert await plaid_item_service.forget_connections_without_access() == 1

    assert await _connected_banks(db) == []
    removed_at_plaid.assert_not_awaited()
    assert "item-broken can't be decrypted" in caplog.text


@pytest.mark.parametrize("action", ["remove", "delete_workspace"])
async def test_a_token_that_cannot_be_decrypted_does_not_stop_a_removal(
    db: AsyncSession, test_user: User, test_org: Organization, member: User,
    removed_at_plaid: AsyncMock, caplog: pytest.LogCaptureFixture, action: str,
) -> None:
    await _connect(test_org, member, "broken")
    await _connect(test_org, member, "fine")
    broken = (await db.scalars(select(PlaidItem).where(PlaidItem.institution_name == "broken"))).one()
    broken.access_token_encrypted = "written-with-another-key"
    await db.flush()

    if action == "remove":
        await organization_service.remove_member(test_org.id, member.id, test_user.id)
        assert await organization_repo.get_member(db, test_org.id, member.id) is None
        assert await _connected_banks(db) == []
    else:
        await organization_service.delete_organization(test_org.id, test_user.id)

    removed_at_plaid.assert_awaited_once_with("access-fine")
    assert "item-broken can't be decrypted" in caplog.text

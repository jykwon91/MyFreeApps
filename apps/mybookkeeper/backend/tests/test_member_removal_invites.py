"""Invites a member sent stop working once they can't send any: removed, or no longer an admin."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.organization.organization_invite import OrganizationInvite
from app.models.user.user import User
from app.repositories import organization_repo
from app.services.organization import organization_service


def _user(email: str) -> User:
    return User(
        id=uuid.uuid4(), email=email, hashed_password="fakehash",
        is_active=True, is_superuser=False, is_verified=True,
    )


@pytest.fixture(autouse=True)
def _same_session(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    @asynccontextmanager
    async def _on() -> AsyncIterator[AsyncSession]:
        yield db

    monkeypatch.setattr(organization_service, "unit_of_work", _on)


@pytest_asyncio.fixture()
async def admin(db: AsyncSession, test_user: User, test_org: Organization) -> User:
    user = _user("former-admin@example.com")
    db.add(user)
    await db.flush()
    invite = await organization_repo.create_invite(db, test_org.id, user.email, "admin", test_user.id)
    await organization_repo.accept_invite(db, invite, user.id)
    await db.flush()
    return user


async def _invite(db: AsyncSession, org: Organization, email: str, by: User) -> OrganizationInvite:
    return await organization_repo.create_invite(db, org.id, email, "admin", by.id)


async def _set_role(db: AsyncSession, org: Organization, user: User, role: str | None) -> None:
    """Change the row alone, cancelling nothing: ``None`` removes the membership."""
    member = await organization_repo.get_member(db, org.id, user.id)
    assert member is not None
    if role is None:
        await organization_repo.remove_member(db, member)
    else:
        await organization_repo.update_member_role(db, member, role)


async def test_a_removed_admin_cannot_come_back_through_an_invite_they_sent(
    db: AsyncSession, test_user: User, test_org: Organization, admin: User,
) -> None:
    other_account = _user("other-address@example.com")
    db.add(other_account)
    invite = await _invite(db, test_org, other_account.email, admin)

    await organization_service.remove_member(test_org.id, admin.id, test_user.id)

    with pytest.raises(LookupError):
        await organization_service.accept_invite(invite.token, other_account.id)


@pytest.mark.parametrize("role", ["user", "viewer"])
async def test_a_demoted_admin_keeps_no_open_invites(
    db: AsyncSession, test_user: User, test_org: Organization, admin: User, role: str,
) -> None:
    invite = await _invite(db, test_org, "someone@example.com", admin)

    await organization_service.update_member_role(test_org.id, admin.id, role, test_user.id)

    assert await organization_repo.get_invite_by_token(db, invite.token) is None


async def test_invites_from_others_and_accepted_ones_stay(
    db: AsyncSession, test_user: User, test_org: Organization, admin: User,
) -> None:
    theirs = await _invite(db, test_org, "someone@example.com", test_user)
    joined = _user("joined@example.com")
    db.add(joined)
    await db.flush()
    accepted = await _invite(db, test_org, joined.email, admin)
    await organization_repo.accept_invite(db, accepted, joined.id)

    await organization_service.remove_member(test_org.id, admin.id, test_user.id)

    remaining = {i.id for i in await organization_repo.list_invites(db, test_org.id)}
    assert {theirs.id, accepted.id} <= remaining
    assert await organization_repo.get_member(db, test_org.id, joined.id) is not None


@pytest.mark.parametrize("role", [None, "user", "viewer"])
async def test_an_admin_who_lost_the_role_after_the_route_checked_it_sends_no_invite(
    db: AsyncSession, test_org: Organization, admin: User, role: str | None,
) -> None:
    await _set_role(db, test_org, admin, role)

    with pytest.raises(PermissionError, match="Only an owner or admin"):
        await organization_service.create_invite(test_org.id, "someone@example.com", "admin", admin.id)

    emails = [i.email for i in await organization_repo.list_invites(db, test_org.id)]
    assert "someone@example.com" not in emails


@pytest.mark.parametrize("role", [None, "user", "viewer"])
async def test_an_open_invite_from_someone_who_can_no_longer_invite_is_refused(
    db: AsyncSession, test_org: Organization, admin: User, role: str | None,
) -> None:
    """Left over from before such invites were cancelled with the role."""
    invitee = _user("invitee@example.com")
    db.add(invitee)
    invite = await _invite(db, test_org, invitee.email, admin)
    await _set_role(db, test_org, admin, role)

    with pytest.raises(PermissionError, match="can no longer invite people"):
        await organization_service.accept_invite(invite.token, invitee.id)

    assert await organization_repo.get_member(db, test_org.id, invitee.id) is None


async def test_an_admins_invite_still_works(db: AsyncSession, test_org: Organization, admin: User) -> None:
    invitee = _user("invitee@example.com")
    db.add(invitee)
    await db.flush()
    invite = await organization_service.create_invite(test_org.id, invitee.email, "user", admin.id)

    assert (await organization_service.accept_invite(invite.token, invitee.id)).org_role == "user"

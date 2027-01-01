"""Tests for organization service — create, members, invites, role changes."""
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.documents.document import Document
from app.models.organization.organization import Organization
from app.models.organization.organization_invite import OrganizationInvite
from app.models.organization.organization_member import OrganizationMember
from app.models.user.user import User
from app.repositories import organization_repo
from app.services.organization import organization_service


@pytest_asyncio.fixture()
async def owner(db: AsyncSession) -> User:
    user = User(
        id=uuid.uuid4(),
        email="owner@example.com",
        hashed_password="fakehash",
        is_active=True,
        is_superuser=False,
        is_verified=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@pytest_asyncio.fixture()
async def member_user(db: AsyncSession) -> User:
    user = User(
        id=uuid.uuid4(),
        email="member@example.com",
        hashed_password="fakehash",
        is_active=True,
        is_superuser=False,
        is_verified=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@pytest_asyncio.fixture()
async def org_with_owner(db: AsyncSession, owner: User) -> Organization:
    org = await organization_repo.create(db, "Test Workspace", owner.id)
    await db.commit()
    await db.refresh(org)
    return org


@pytest.fixture(autouse=True)
def _patch_session(db: AsyncSession):
    @asynccontextmanager
    async def _fake_session():
        yield db

    with (
        patch("app.services.organization.organization_service.AsyncSessionLocal", _fake_session),
        patch("app.services.organization.organization_service.unit_of_work", _fake_session),
        patch("app.services.organization.organization_service.send_invite_email", return_value=True),
    ):
        yield


class TestCreateOrganization:
    @pytest.mark.asyncio
    async def test_creates_org_with_owner_member(
        self, db: AsyncSession, owner: User
    ) -> None:
        org = await organization_service.create_organization("My Workspace", owner.id)
        assert org.name == "My Workspace"
        assert org.created_by == owner.id

        member = await organization_repo.get_member(db, org.id, owner.id)
        assert member is not None
        assert member.org_role == "owner"


class TestListOrganizations:
    @pytest.mark.asyncio
    async def test_lists_user_orgs(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        orgs = await organization_service.list_user_organizations(owner.id)
        assert len(orgs) >= 1
        names = [o["name"] for o in orgs]
        assert "Test Workspace" in names


class TestMemberManagement:
    @pytest.mark.asyncio
    async def test_list_members(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        members = await organization_service.list_members(org_with_owner.id)
        assert len(members) == 1
        assert members[0]["user_id"] == owner.id
        assert members[0]["org_role"] == "owner"

    @pytest.mark.asyncio
    async def test_cannot_change_own_role(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with pytest.raises(ValueError, match="Cannot change your own role"):
            await organization_service.update_member_role(
                org_with_owner.id, owner.id, "admin", owner.id,
            )

    @pytest.mark.asyncio
    async def test_cannot_change_owner_role(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        member = OrganizationMember(
            organization_id=org_with_owner.id,
            user_id=member_user.id,
            org_role="admin",
        )
        db.add(member)
        await db.commit()

        with pytest.raises(ValueError, match="Cannot change the owner"):
            await organization_service.update_member_role(
                org_with_owner.id, owner.id, "admin", member_user.id,
            )

    @pytest.mark.asyncio
    async def test_cannot_assign_owner_role(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        member = OrganizationMember(
            organization_id=org_with_owner.id,
            user_id=member_user.id,
            org_role="user",
        )
        db.add(member)
        await db.commit()

        with pytest.raises(ValueError, match="Cannot assign owner role"):
            await organization_service.update_member_role(
                org_with_owner.id, member_user.id, "owner", owner.id,
            )

    @pytest.mark.asyncio
    async def test_cannot_remove_self(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with pytest.raises(ValueError, match="Cannot remove yourself"):
            await organization_service.remove_member(
                org_with_owner.id, owner.id, owner.id,
            )

    @pytest.mark.asyncio
    async def test_cannot_remove_owner(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        member = OrganizationMember(
            organization_id=org_with_owner.id,
            user_id=member_user.id,
            org_role="admin",
        )
        db.add(member)
        await db.commit()

        with pytest.raises(ValueError, match="Cannot remove the owner"):
            await organization_service.remove_member(
                org_with_owner.id, owner.id, member_user.id,
            )


class TestInvites:
    @pytest.mark.asyncio
    async def test_create_invite(
        self, db: AsyncSession, owner: User, org_with_owner: Organization,
        caplog: pytest.LogCaptureFixture,
    ) -> None:
        with caplog.at_level(logging.INFO):
            invite = await organization_service.create_invite(
                org_with_owner.id, "new@example.com", "user", owner.id,
            )
        # Logs carry the invite id and the address's domain, never the address.
        assert "new@example.com" not in caplog.text
        assert f"invite={invite.id} email=***@example.com" in caplog.text
        assert invite.email == "new@example.com"
        assert invite.org_role == "user"
        assert invite.status == "pending"
        assert invite.token is not None
        assert invite.email_sent is True

    @pytest.mark.asyncio
    async def test_create_invite_sends_email(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with patch(
            "app.services.organization.organization_service.send_invite_email",
            return_value=True,
        ) as mock_send:
            invite = await organization_service.create_invite(
                org_with_owner.id, "recipient@example.com", "admin", owner.id,
            )
            mock_send.assert_called_once_with(
                recipient_email="recipient@example.com",
                org_name=org_with_owner.name,
                org_role="admin",
                inviter_name=owner.email,
                invite_token=invite.token,
            )
            assert invite.email_sent is True

    @pytest.mark.asyncio
    async def test_create_invite_email_failure_sets_flag_false(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with patch(
            "app.services.organization.organization_service.send_invite_email",
            return_value=False,
        ):
            invite = await organization_service.create_invite(
                org_with_owner.id, "recipient@example.com", "user", owner.id,
            )
            assert invite.email_sent is False

    @pytest.mark.asyncio
    async def test_cannot_invite_as_owner(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with pytest.raises(ValueError, match="Cannot invite as owner"):
            await organization_service.create_invite(
                org_with_owner.id, "new@example.com", "owner", owner.id,
            )

    @pytest.mark.asyncio
    async def test_accept_invite(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        invite = await organization_service.create_invite(
            org_with_owner.id, "member@example.com", "viewer", owner.id,
        )
        member = await organization_service.accept_invite(invite.token, member_user.id)
        assert member.organization_id == org_with_owner.id
        assert member.org_role == "viewer"

    @pytest.mark.asyncio
    async def test_someone_else_with_the_link_cannot_join(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        invite = await organization_service.create_invite(
            org_with_owner.id, "someone-else@example.com", "admin", owner.id,
        )
        with pytest.raises(PermissionError):
            await organization_service.accept_invite(invite.token, member_user.id)
        assert await organization_repo.get_member(db, org_with_owner.id, member_user.id) is None
        assert (await db.get(OrganizationInvite, invite.id)).status == "pending"

    @pytest.mark.asyncio
    async def test_unverified_user_with_matching_email_cannot_join(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        invite = await organization_service.create_invite(
            org_with_owner.id, "member@example.com", "admin", owner.id,
        )
        member_user.is_verified = False
        await db.commit()
        with pytest.raises(PermissionError, match="Verify your email"):
            await organization_service.accept_invite(invite.token, member_user.id)
        assert await organization_repo.get_member(db, org_with_owner.id, member_user.id) is None
        assert (await db.get(OrganizationInvite, invite.id)).status == "pending"

    @pytest.mark.asyncio
    async def test_accepting_ignores_email_case(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        invite = await organization_service.create_invite(
            org_with_owner.id, " Member@Example.COM ", "viewer", owner.id,
        )
        assert invite.email == "member@example.com"
        member = await organization_service.accept_invite(invite.token, member_user.id)
        assert member.org_role == "viewer"

    @pytest.mark.asyncio
    async def test_inviting_again_replaces_the_pending_invite(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        first = await organization_service.create_invite(
            org_with_owner.id, "new@example.com", "viewer", owner.id,
        )
        first_id, first_token = first.id, first.token
        second = await organization_service.create_invite(
            org_with_owner.id, "NEW@example.com", "user", owner.id,
        )
        assert second.token != first_token
        assert await organization_repo.get_invite_by_token(db, first_token) is None
        remaining = await organization_repo.list_invites(db, org_with_owner.id)
        assert [invite.id for invite in remaining] == [second.id]
        assert first_id != second.id

    @pytest.mark.asyncio
    async def test_inviting_again_keeps_other_people_and_accepted_invites(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        accepted = await organization_service.create_invite(
            org_with_owner.id, "member@example.com", "viewer", owner.id,
        )
        member = await organization_service.accept_invite(accepted.token, member_user.id)
        await db.delete(member)
        await db.flush()
        other_org = Organization(name="Other", created_by=owner.id)
        db.add(other_org)
        await db.flush()
        db.add(OrganizationMember(organization_id=other_org.id, user_id=owner.id, org_role="owner"))
        await db.flush()
        other_person = await organization_service.create_invite(
            org_with_owner.id, "other@example.com", "viewer", owner.id,
        )
        other_workspace = await organization_service.create_invite(
            other_org.id, "member@example.com", "viewer", owner.id,
        )

        await organization_service.create_invite(
            org_with_owner.id, "member@example.com", "user", owner.id,
        )

        assert await db.get(OrganizationInvite, accepted.id) is not None
        assert await db.get(OrganizationInvite, other_person.id) is not None
        assert await db.get(OrganizationInvite, other_workspace.id) is not None

    @pytest.mark.asyncio
    async def test_old_link_survives_when_the_new_email_fails(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        first = await organization_service.create_invite(
            org_with_owner.id, "new@example.com", "viewer", owner.id,
        )
        first_token = first.token
        with patch(
            "app.services.organization.organization_service.send_invite_email",
            return_value=False,
        ):
            second = await organization_service.create_invite(
                org_with_owner.id, "new@example.com", "user", owner.id,
            )
        assert second.email_sent is False
        assert await organization_repo.get_invite_by_token(db, first_token) is not None

    @pytest.mark.asyncio
    async def test_existing_member_found_whatever_the_case(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with pytest.raises(ValueError, match="already a member"):
            await organization_service.create_invite(
                org_with_owner.id, owner.email.upper(), "viewer", owner.id,
            )

    @pytest.mark.asyncio
    async def test_accept_expired_invite(
        self, db: AsyncSession, owner: User, member_user: User, org_with_owner: Organization
    ) -> None:
        invite = await organization_repo.create_invite(
            db, org_with_owner.id, "member@example.com", "user", owner.id,
        )
        invite.expires_at = datetime.now(timezone.utc) - timedelta(days=1)
        await db.commit()

        with pytest.raises(ValueError, match="expired"):
            await organization_service.accept_invite(invite.token, member_user.id)

    @pytest.mark.asyncio
    async def test_invite_already_member_blocked_at_create(
        self, db: AsyncSession, owner: User, org_with_owner: Organization
    ) -> None:
        with pytest.raises(ValueError, match="already a member"):
            await organization_service.create_invite(
                org_with_owner.id, owner.email, "user", owner.id,
            )

    @pytest.mark.asyncio
    async def test_accept_invalid_token(
        self, db: AsyncSession, member_user: User
    ) -> None:
        with pytest.raises(LookupError, match="not found"):
            await organization_service.accept_invite("bogus_token", member_user.id)


class TestDeleteOrganizationStoredFiles:
    @staticmethod
    async def _org_with_file(db: AsyncSession, owner: User, name: str, key: str) -> Organization:
        org = await organization_repo.create(db, name, owner.id)
        db.add(Document(organization_id=org.id, user_id=owner.id, file_storage_key=key))
        await db.commit()
        return org

    @pytest.mark.asyncio
    async def test_removes_the_orgs_files_and_no_one_elses(self, db: AsyncSession, owner: User) -> None:
        doomed = await self._org_with_file(db, owner, "Doomed", "doomed.pdf")
        kept = await self._org_with_file(db, owner, "Kept", "kept.pdf")

        with patch("app.services.user.account_deletion_service.get_storage") as get_storage:
            await organization_service.delete_organization(doomed.id, owner.id)

        get_storage.return_value.delete_file.assert_called_once_with("doomed.pdf")
        assert await organization_repo.get_by_id(db, doomed.id) is None
        assert await organization_repo.get_by_id(db, kept.id) is not None
        remaining = (await db.scalars(select(Document.file_storage_key))).all()
        assert "kept.pdf" in remaining

    @pytest.mark.asyncio
    async def test_a_storage_failure_does_not_undo_the_delete(
        self, db: AsyncSession, owner: User, caplog: pytest.LogCaptureFixture,
    ) -> None:
        org = await self._org_with_file(db, owner, "Doomed", "doomed.pdf")

        with (
            patch("app.services.user.account_deletion_service.get_storage") as get_storage,
            caplog.at_level(logging.ERROR),
        ):
            get_storage.return_value.delete_file.side_effect = ConnectionError("down")
            await organization_service.delete_organization(org.id, owner.id)

        assert await organization_repo.get_by_id(db, org.id) is None
        assert "doomed.pdf" in caplog.text

    @pytest.mark.asyncio
    async def test_a_missing_org_removes_no_files(self, owner: User) -> None:
        with (
            patch("app.services.user.account_deletion_service.get_storage") as get_storage,
            pytest.raises(LookupError),
        ):
            await organization_service.delete_organization(uuid.uuid4(), owner.id)

        get_storage.return_value.delete_file.assert_not_called()

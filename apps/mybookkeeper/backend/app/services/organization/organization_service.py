"""Organization management — create, invite, accept, role changes."""
import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.auth_events import AuthEventType
from platform_shared.services.auth_event_service import log_auth_event
from platform_shared.core.mask_email import mask_email

from app.core.organization_invite_messages import (
    INVITE_SENDER_NO_LONGER_ALLOWED_MESSAGE,
    INVITER_NOT_ALLOWED_MESSAGE,
)
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.organization.organization import Organization
from app.models.organization.organization_invite import OrganizationInvite
from app.models.organization.organization_member import OrgRole, OrganizationMember
from app.repositories import integration_repo, organization_repo, user_repo
from app.repositories.leases import signed_lease_repo
from app.repositories.user import account_files_repo
from app.services.organization.invite_email import send_invite_email
from app.services.plaid import plaid_item_service
from app.services.user.account_deletion_service import remove_stored_files

logger = logging.getLogger(__name__)


async def create_organization(name: str, user_id: uuid.UUID) -> Organization:
    async with unit_of_work() as db:
        org = await organization_repo.create(db, name, user_id)
        logger.info("ORG_ACTION create org=%s user=%s", org.id, user_id)
        return org


async def list_user_organizations(
    user_id: uuid.UUID,
) -> list[dict]:
    """List all orgs a user belongs to, with their role."""
    async with AsyncSessionLocal() as db:
        memberships = await organization_repo.list_for_user(db, user_id)
        return [
            {
                "id": m.organization.id,
                "name": m.organization.name,
                "org_role": m.org_role,
                "is_demo": m.organization.is_demo,
                "created_at": m.organization.created_at,
            }
            for m in memberships
        ]


async def get_organization(org_id: uuid.UUID) -> Organization | None:
    async with AsyncSessionLocal() as db:
        return await organization_repo.get_by_id(db, org_id)


async def update_organization(
    org_id: uuid.UUID, name: str, user_id: uuid.UUID
) -> Organization:
    async with unit_of_work() as db:
        org = await organization_repo.get_by_id(db, org_id)
        if not org:
            raise LookupError("Organization not found")
        result = await organization_repo.update(db, org, name)
        logger.info("ORG_ACTION update org=%s user=%s", org_id, user_id)
        return result


async def delete_organization(org_id: uuid.UUID, user_id: uuid.UUID) -> None:
    async with unit_of_work() as db:
        org = await organization_repo.get_by_id(db, org_id)
        if not org:
            raise LookupError("Organization not found")
        storage_keys = await account_files_repo.list_storage_keys(db, [org_id])
        bank_tokens = await plaid_item_service.list_access_tokens_for_organization(db, org_id)
        await signed_lease_repo.hard_delete_for_organization(db, org_id)
        await organization_repo.delete(db, org)
        logger.info("ORG_ACTION delete org=%s user=%s", org_id, user_id)
    remove_stored_files(storage_keys)
    await plaid_item_service.revoke_access_tokens(bank_tokens)


async def list_members(
    org_id: uuid.UUID,
) -> list[dict]:
    async with AsyncSessionLocal() as db:
        members = await organization_repo.list_members(db, org_id)
        return [
            {
                "id": m.id,
                "organization_id": m.organization_id,
                "user_id": m.user_id,
                "org_role": m.org_role,
                "joined_at": m.joined_at,
                "user_email": m.user.email if m.user else None,
                "user_name": m.user.name if m.user else None,
            }
            for m in members
        ]


async def update_member_role(
    org_id: uuid.UUID,
    target_user_id: uuid.UUID,
    new_role: str,
    acting_user_id: uuid.UUID,
) -> OrganizationMember:
    if target_user_id == acting_user_id:
        raise ValueError("Cannot change your own role")
    valid_assignable_roles = {OrgRole.ADMIN, OrgRole.USER, OrgRole.VIEWER}
    try:
        parsed_role = OrgRole(new_role)
    except ValueError:
        raise ValueError(f"Invalid role: {new_role!r}")
    if parsed_role not in valid_assignable_roles:
        raise ValueError("Cannot assign owner role — use ownership transfer")

    bank_tokens: list[str] = []
    async with unit_of_work() as db:
        member = await organization_repo.get_member_for_update(db, org_id, target_user_id)
        if not member:
            raise LookupError("Member not found")
        if member.org_role == "owner":
            raise ValueError("Cannot change the owner's role")
        await _require_owner_to_touch_admin(
            db, org_id, member, acting_user_id, "Only the owner can change an admin's role",
        )

        old_role = member.org_role
        result = await organization_repo.update_member_role(db, member, new_role)
        if parsed_role != OrgRole.ADMIN:
            await _cancel_their_invites(db, org_id, target_user_id)
        if parsed_role == OrgRole.VIEWER:
            bank_tokens = await _disconnect_their_integrations(
                db, org_id, target_user_id, reason="made_viewer", acting_user_id=acting_user_id,
            )
        logger.info(
            "ORG_ACTION role_change org=%s target=%s old=%s new=%s by=%s",
            org_id, target_user_id, old_role, new_role, acting_user_id,
        )
    await plaid_item_service.revoke_access_tokens(bank_tokens)
    return result


async def _require_owner_to_touch_admin(
    db: AsyncSession,
    org_id: uuid.UUID,
    target: OrganizationMember,
    acting_user_id: uuid.UUID,
    message: str,
) -> None:
    """Only the owner may demote or remove an admin; admins manage users and viewers."""
    if target.org_role != OrgRole.ADMIN:
        return
    acting = await organization_repo.get_member(db, org_id, acting_user_id)
    if acting is None or acting.org_role != OrgRole.OWNER:
        raise PermissionError(message)


async def _cancel_their_invites(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> None:
    """Cancel the invites ``user_id`` sent, once they can no longer send one.

    An open invite would let them back in, through another address of theirs.
    """
    cancelled = await organization_repo.delete_pending_invites_from(db, org_id, user_id)
    if cancelled:
        logger.info("ORG_ACTION cancel_invites_of org=%s inviter=%s count=%d", org_id, user_id, cancelled)


async def _disconnect_their_integrations(
    db: AsyncSession,
    org_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    reason: str,
    acting_user_id: uuid.UUID,
) -> list[str]:
    """Delete the connections ``user_id`` made, once they can no longer make one.

    Returns the bank access tokens to revoke at Plaid after the commit.

    A Gmail connection is the connecting member's mailbox, not the org's, and a
    bank connection is their sign-in at their bank. Call
    after the membership change is flushed: a connect finishing at the same time
    holds a share lock on the membership, so that change waits for it, and under
    READ COMMITTED this query then sees the connection it saved.
    """
    for provider in await integration_repo.delete_connected_by(db, org_id, user_id):
        await log_auth_event(
            db,
            event_type=AuthEventType.OAUTH_DISCONNECT,
            user_id=user_id,
            succeeded=True,
            metadata={"provider": provider, "reason": reason, "by": str(acting_user_id)},
        )
    return await plaid_item_service.forget_connections_of_member(
        db, user_id=user_id, organization_id=org_id,
    )


async def remove_member(
    org_id: uuid.UUID,
    target_user_id: uuid.UUID,
    acting_user_id: uuid.UUID,
) -> None:
    if target_user_id == acting_user_id:
        raise ValueError("Cannot remove yourself")

    async with unit_of_work() as db:
        member = await organization_repo.get_member_for_update(db, org_id, target_user_id)
        if not member:
            raise LookupError("Member not found")
        if member.org_role == "owner":
            raise ValueError("Cannot remove the owner")
        await _require_owner_to_touch_admin(
            db, org_id, member, acting_user_id, "Only the owner can remove an admin",
        )

        await organization_repo.remove_member(db, member)
        await _cancel_their_invites(db, org_id, target_user_id)
        bank_tokens = await _disconnect_their_integrations(
            db, org_id, target_user_id, reason="member_removed", acting_user_id=acting_user_id,
        )
        logger.info(
            "ORG_ACTION remove_member org=%s target=%s by=%s",
            org_id, target_user_id, acting_user_id,
        )
    await plaid_item_service.revoke_access_tokens(bank_tokens)


async def _may_invite(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    """Whether ``user_id`` may bring people into the org, held true until this transaction ends."""
    member = await organization_repo.lock_member(db, org_id, user_id)
    return member is not None and member.org_role in (OrgRole.OWNER, OrgRole.ADMIN)


async def create_invite(
    org_id: uuid.UUID,
    email: str,
    org_role: str,
    invited_by: uuid.UUID,
) -> OrganizationInvite:
    if org_role == "owner":
        raise ValueError("Cannot invite as owner")

    email = email.strip().lower()

    async with unit_of_work() as db:
        # The route's check is over: they may have been removed or demoted since.
        # Held, a removal waits for this invite and then cancels it with their others.
        if not await _may_invite(db, org_id, invited_by):
            raise PermissionError(INVITER_NOT_ALLOWED_MESSAGE)

        existing_user = await user_repo.get_by_email_ci(db, email)
        if existing_user:
            existing_member = await organization_repo.get_member(db, org_id, existing_user.id)
            if existing_member:
                raise ValueError("This user is already a member of this organization")

        invite = await organization_repo.create_invite(
            db, org_id, email, org_role, invited_by,
        )

        org = await organization_repo.get_by_id(db, org_id)
        inviter = await user_repo.get_by_id(db, invited_by)
        inviter_display = (
            (inviter.name or inviter.email) if inviter else "A team member"
        )
        org_name = org.name if org else "your organization"

        email_sent = await send_invite_email(
            recipient_email=email,
            org_name=org_name,
            org_role=org_role,
            inviter_name=inviter_display,
            invite_token=invite.token,
        )
        invite.email_sent = email_sent

        # Inviting someone again replaces their pending invite, so only the newest link
        # works. If the email failed, the older link is still the only one they have.
        if email_sent:
            await organization_repo.delete_other_pending_invites(db, org_id, email, invite.id)

        logger.info(
            "ORG_ACTION invite org=%s invite=%s email=%s role=%s by=%s email_sent=%s",
            org_id, invite.id, mask_email(email), org_role, invited_by, email_sent,
        )
        return invite


async def list_invites(org_id: uuid.UUID) -> list[OrganizationInvite]:
    async with AsyncSessionLocal() as db:
        invites = await organization_repo.list_invites(db, org_id)
        return list(invites)


async def cancel_invite(
    org_id: uuid.UUID, invite_id: uuid.UUID, acting_user_id: uuid.UUID,
) -> None:
    async with unit_of_work() as db:
        invite = await organization_repo.cancel_invite(db, invite_id, org_id)
        if not invite:
            raise LookupError("Invite not found or already accepted")
        logger.info(
            "ORG_ACTION cancel_invite org=%s invite=%s by=%s",
            org_id, invite_id, acting_user_id,
        )


async def get_invite_info(token: str) -> dict:
    """Get invite details for preview — no auth required."""
    async with AsyncSessionLocal() as db:
        invite = await organization_repo.get_invite_by_token(db, token)
        if not invite:
            raise LookupError("Invite not found or expired")

        org = await organization_repo.get_by_id(db, invite.organization_id)
        inviter = await user_repo.get_by_id(db, invite.invited_by)
        invitee = await user_repo.get_by_email_ci(db, invite.email)

        expires = invite.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)

        return {
            "org_name": org.name if org else "Unknown",
            "org_role": invite.org_role,
            "inviter_name": (inviter.name or inviter.email) if inviter else "A team member",
            "email": invite.email,
            "expires_at": expires,
            "is_expired": expires < datetime.now(timezone.utc),
            "user_exists": invitee is not None,
        }


async def accept_invite(
    token: str, user_id: uuid.UUID
) -> OrganizationMember:
    async with unit_of_work() as db:
        invite = await organization_repo.get_invite_by_token(db, token)
        if not invite:
            raise LookupError("Invite not found or expired")
        expires = invite.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if expires < datetime.now(timezone.utc):
            raise ValueError("Invite has expired")

        user = await user_repo.get_by_id(db, user_id)
        if not user or user.email.lower() != invite.email.lower():
            logger.warning(
                "ORG_ACTION accept_invite_wrong_user org=%s user=%s",
                invite.organization_id, user_id,
            )
            raise PermissionError("This invite was sent to a different email address")
        if not user.is_verified:
            logger.warning(
                "ORG_ACTION accept_invite_unverified org=%s user=%s",
                invite.organization_id, user_id,
            )
            raise PermissionError("Verify your email address before accepting this invite")

        # Losing the right to invite cancels a sender's open invites, but one whose
        # sender lost it before that rule existed may still be open.
        if not await _may_invite(db, invite.organization_id, invite.invited_by):
            logger.warning(
                "ORG_ACTION accept_invite_sender_not_allowed org=%s inviter=%s",
                invite.organization_id, invite.invited_by,
            )
            raise PermissionError(INVITE_SENDER_NO_LONGER_ALLOWED_MESSAGE)

        existing = await organization_repo.get_member(
            db, invite.organization_id, user_id,
        )
        if existing:
            raise ValueError("Already a member of this organization")

        member = await organization_repo.accept_invite(db, invite, user_id)
        logger.info(
            "ORG_ACTION accept_invite org=%s user=%s role=%s",
            invite.organization_id, user_id, invite.org_role,
        )
        return member

"""Connect, list, reconnect and disconnect a person's banks.

Connecting is one step after Link closes: the browser sends the public token
together with what to do with each account (link to an existing account or
add a new one), and the server exchanges the token, checks the accounts
against Plaid's own list, and stores the connection and its accounts in one
transaction. If anything after the exchange fails, the new item is removed at
Plaid again so no live connection is left with nothing pointing at it.
"""
from __future__ import annotations

import datetime as _dt
import logging
import uuid
from collections import Counter
from collections.abc import Sequence

from cryptography.fernet import InvalidToken
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.plaid_constants import (
    PLAID_CONNECT_NOT_ALLOWED_MESSAGE,
    PLAID_ADDITIONAL_CONSENTED_PRODUCTS,
    PLAID_ERROR_INVALID_PRODUCT,
    PLAID_ERROR_ITEM_NOT_FOUND,
)
from app.core.plaid_item_enums import PLAID_ITEM_STATUS_ACTIVE
from app.core.plaid_link_platform import PlaidLinkPlatform
from app.db.session import unit_of_work
from app.mappers import plaid_account_mapper, plaid_item_mapper
from app.models.integrations.plaid_item import PlaidItem
from app.models.organization.organization_member import OrganizationMember, OrgRole
from app.repositories import organization_repo
from app.repositories.financial_accounts import financial_account_repo
from app.repositories.plaid import plaid_item_repo
from app.schemas.plaid.plaid_account_selection import PlaidAccountSelection
from app.schemas.plaid.plaid_item_create_request import PlaidItemCreateRequest
from app.schemas.plaid.plaid_item_response import PlaidItemResponse
from app.schemas.plaid.plaid_link_token_response import PlaidLinkTokenResponse
from app.schemas.plaid.wire.plaid_wire_account import PlaidWireAccount
from app.schemas.plaid.wire.plaid_wire_link_token_response import PlaidWireLinkTokenResponse
from app.services.plaid import plaid_client
from app.services.plaid.invalid_plaid_connection_error import InvalidPlaidConnectionError
from app.services.plaid.plaid_api_error import PlaidApiError
from app.services.plaid.plaid_item_not_found_error import PlaidItemNotFoundError

logger = logging.getLogger(__name__)


async def create_link_token(
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    item_id: uuid.UUID | None,
    add_investments: bool = False,
    platform: PlaidLinkPlatform = "web",
) -> PlaidLinkTokenResponse:
    """A Link token for a new bank, a reconnect (``item_id``), or — with
    ``add_investments`` — update mode asking an existing item's owner to allow
    investment holdings. ``platform`` is where Link runs (the website or the
    phone app)."""
    if item_id is None:
        token = await _new_connection_link_token(str(user_id), platform)
        return PlaidLinkTokenResponse(link_token=token.link_token, expiration=token.expiration)
    async with unit_of_work() as db:
        item = await _get_owned(db, item_id, user_id=user_id, organization_id=organization_id)
        access_token = item.access_token
    token = await plaid_client.create_link_token(
        client_user_id=str(user_id),
        access_token=access_token,
        additional_consented_products=PLAID_ADDITIONAL_CONSENTED_PRODUCTS if add_investments else (),
        platform=platform,
    )
    return PlaidLinkTokenResponse(link_token=token.link_token, expiration=token.expiration)


async def _new_connection_link_token(
    client_user_id: str, platform: PlaidLinkPlatform,
) -> PlaidWireLinkTokenResponse:
    """New banks ask consent for investments too. If this server's Plaid
    account isn't enabled for Investments, Plaid refuses the whole token with
    INVALID_PRODUCT; connecting a bank must not depend on that, so the token
    is asked again without it and the refusal is logged as an error for the
    operator (the fix is enabling Investments in the Plaid dashboard)."""
    try:
        return await plaid_client.create_link_token(
            client_user_id=client_user_id,
            additional_consented_products=PLAID_ADDITIONAL_CONSENTED_PRODUCTS,
            platform=platform,
        )
    except PlaidApiError as exc:
        if exc.error_code != PLAID_ERROR_INVALID_PRODUCT:
            raise
        logger.error(
            "Plaid refused investments consent on a new Link token: error_type=%s error_code=%s "
            "request_id=%s. Enable Investments for this Plaid account; connecting banks only.",
            exc.error_type, exc.error_code, exc.request_id,
        )
    return await plaid_client.create_link_token(client_user_id=client_user_id, platform=platform)


async def list_items(*, user_id: uuid.UUID, organization_id: uuid.UUID) -> list[PlaidItemResponse]:
    async with unit_of_work() as db:
        items = await plaid_item_repo.list_for_user(
            db, user_id=user_id, organization_id=organization_id,
        )
        accounts = await financial_account_repo.list_for_user(
            db, user_id=user_id, organization_id=organization_id,
        )
    per_item = Counter(a.plaid_item_id for a in accounts if a.plaid_item_id is not None)
    return [plaid_item_mapper.to_response(i, account_count=per_item[i.id]) for i in items]


async def connect(
    *, user_id: uuid.UUID, organization_id: uuid.UUID, payload: PlaidItemCreateRequest,
) -> PlaidItemResponse:
    exchange = await plaid_client.exchange_public_token(payload.public_token)
    access_token = exchange.access_token.get_secret_value()
    try:
        plaid_accounts = {a.account_id: a for a in await plaid_client.get_accounts(access_token)}
        unknown = [s.plaid_account_id for s in payload.accounts if s.plaid_account_id not in plaid_accounts]
        if unknown:
            raise InvalidPlaidConnectionError("An account isn't part of this bank connection")
        async with unit_of_work() as db:
            # Rechecked here, locked: they may have been removed, or made a
            # viewer, while they were signing in at the bank.
            member = await organization_repo.lock_member(db, organization_id, user_id)
            if not _may_connect(member):
                raise InvalidPlaidConnectionError(PLAID_CONNECT_NOT_ALLOWED_MESSAGE)
            if await plaid_item_repo.get_by_plaid_item_id(db, exchange.item_id) is not None:
                raise InvalidPlaidConnectionError("This bank connection is already saved")
            item = PlaidItem(
                user_id=user_id,
                organization_id=organization_id,
                plaid_item_id=exchange.item_id,
                institution_id=payload.institution_id,
                institution_name=payload.institution_name,
            )
            item.access_token = access_token
            item = await plaid_item_repo.create(db, item)
            for selection in payload.accounts:
                await _attach_account(
                    db, item, selection, plaid_accounts[selection.plaid_account_id],
                )
            return plaid_item_mapper.to_response(item, account_count=len(payload.accounts))
    except Exception:
        await _remove_quietly(access_token, plaid_item_id=exchange.item_id)
        raise


def _may_connect(member: OrganizationMember | None) -> bool:
    """Whether this membership lets a person have a bank connected to the workspace."""
    return member is not None and member.org_role != OrgRole.VIEWER


async def _attach_account(
    db: AsyncSession,
    item: PlaidItem,
    selection: PlaidAccountSelection,
    plaid_account: PlaidWireAccount,
) -> None:
    today = _dt.date.today()
    if selection.financial_account_id is None:
        await financial_account_repo.create(db, plaid_account_mapper.new_account(
            plaid_account,
            user_id=item.user_id,
            organization_id=item.organization_id,
            plaid_item_id=item.id,
            institution_name=item.institution_name,
            default_transaction_scope=selection.default_transaction_scope,
            today=today,
        ))
        return
    account = await financial_account_repo.get(
        db,
        account_id=selection.financial_account_id,
        user_id=item.user_id,
        organization_id=item.organization_id,
    )
    if account is None:
        raise InvalidPlaidConnectionError("An account to link was not found")
    if account.plaid_item_id is not None:
        raise InvalidPlaidConnectionError(f"{account.name} is already synced from a bank")
    fields: dict[str, object] = {
        "plaid_item_id": item.id,
        "plaid_account_id": plaid_account.account_id,
        "default_transaction_scope": selection.default_transaction_scope,
    }
    balance = plaid_account_mapper.balance_cents_for(plaid_account)
    if balance is not None:
        fields["current_balance_cents"] = balance
        fields["balance_as_of"] = today
    if account.mask is None:
        fields["mask"] = plaid_account_mapper.mask_for(plaid_account)
    if account.institution_name is None and item.institution_name:
        fields["institution_name"] = item.institution_name
    await financial_account_repo.update_fields(db, account, fields)


async def mark_reconnected(
    *, item_id: uuid.UUID, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> PlaidItemResponse:
    """Link update mode finished: the bank accepted the new sign-in, or the
    person allowed investments."""
    async with unit_of_work() as db:
        item = await _get_owned(db, item_id, user_id=user_id, organization_id=organization_id)
        item.status = PLAID_ITEM_STATUS_ACTIVE
        item.error_type = None
        item.error_code = None
        # The person may have just allowed investments; the sync that follows
        # asks again instead of trusting the old refusal.
        item.investments_status = None
        item.investments_error_code = None
        await db.flush()
        accounts = await financial_account_repo.list_by_plaid_item(db, item.id)
        return plaid_item_mapper.to_response(item, account_count=len(accounts))


async def disconnect(*, item_id: uuid.UUID, user_id: uuid.UUID, organization_id: uuid.UUID) -> None:
    """Revoke the connection at Plaid, then forget it. The accounts and every
    transaction stay; they just stop syncing.

    Raises ``PlaidApiError`` (and keeps the connection) when Plaid refuses for
    any reason but "already gone", so the person never believes access was
    revoked when it wasn't.
    """
    async with unit_of_work() as db:
        await _get_owned(db, item_id, user_id=user_id, organization_id=organization_id)
        item = await plaid_item_repo.lock(db, item_id)
        if item is None:
            raise PlaidItemNotFoundError(str(item_id))
        await _remove_at_plaid(item.access_token)
        await _forget(db, item)


async def _remove_at_plaid(access_token: str) -> None:
    """Revoke a connection. One Plaid no longer has counts as revoked; any other refusal is raised."""
    try:
        await plaid_client.remove_item(access_token)
    except PlaidApiError as exc:
        if exc.error_code != PLAID_ERROR_ITEM_NOT_FOUND:
            raise


async def _forget(db: AsyncSession, item: PlaidItem) -> None:
    """``item`` must already be locked: a sync locks it before its accounts."""
    await financial_account_repo.unlink_plaid_item(db, item.id)
    await plaid_item_repo.delete(db, item.id)


async def forget_connections_of_member(
    db: AsyncSession, *, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> list[str]:
    """Drop the connections a member made in a workspace they can no longer
    write to, keeping the accounts. Returns the access tokens to revoke at
    Plaid once the caller's transaction commits."""
    items = await plaid_item_repo.lock_for_user(db, user_id=user_id, organization_id=organization_id)
    access_tokens = _readable_access_tokens(items)
    for item in items:
        await _forget(db, item)
    return access_tokens


async def forget_connections_without_access() -> int:
    """Drop, here and at Plaid, every connection whose owner was removed from
    the workspace or made a viewer. Removing or demoting someone does this at
    once; this catches those from before it did. One person failing never stops
    the rest. Returns how many people's connections were dropped."""
    async with unit_of_work() as db:
        owners = await plaid_item_repo.list_owners_without_access(db)
    dropped = 0
    for organization_id, user_id in owners:
        try:
            dropped += await _forget_if_without_access(organization_id, user_id)
        except Exception:
            logger.exception(
                "Could not drop the bank connections of user %s in org %s", user_id, organization_id,
            )
    return dropped


async def _forget_if_without_access(organization_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    """Revoke each connection at Plaid, then forget it. One Plaid wouldn't revoke
    is kept for the next run: its token is the only way to revoke it."""
    dropped = 0
    async with unit_of_work() as db:
        # Rechecked, locked: they may have been let back in since the list was read.
        if _may_connect(await organization_repo.lock_member(db, organization_id, user_id)):
            return False
        for item in await plaid_item_repo.lock_for_user(db, user_id=user_id, organization_id=organization_id):
            # Someone removed has no membership to lock, and waiting for a sync or
            # for Plaid takes long enough for them to be let back in.
            if _may_connect(await organization_repo.get_member(db, organization_id, user_id)):
                break
            if await _revoked_or_unreadable(item):
                await _forget(db, item)
                dropped += 1
    if dropped:
        logger.info(
            "Dropped %d bank connections of user %s, who lost access to org %s", dropped, user_id, organization_id,
        )
    return dropped > 0


async def _revoked_or_unreadable(item: PlaidItem) -> bool:
    """Whether nothing more can be done for ``item`` at Plaid: it is revoked, or its token can't be read."""
    for access_token in _readable_access_tokens([item]):
        try:
            await _remove_at_plaid(access_token)
        except PlaidApiError as exc:
            logger.error(
                "Could not remove Plaid item %s, so it is kept for the next try: "
                "error_type=%s error_code=%s request_id=%s",
                item.plaid_item_id, exc.error_type, exc.error_code, exc.request_id,
            )
            return False
    return True


def _readable_access_tokens(items: Sequence[PlaidItem]) -> list[str]:
    """The items' access tokens, leaving out any that can't be decrypted.

    Removing a person, a workspace or an account must not fail on one: the
    connection is deleted here anyway. It can't be revoked at Plaid without its
    token, so it is logged by Plaid's id for the operator to remove there.
    """
    access_tokens: list[str] = []
    for item in items:
        try:
            access_tokens.append(item.access_token)
        except InvalidToken:
            logger.error(
                "The access token of Plaid item %s can't be decrypted, so it wasn't removed at Plaid",
                item.plaid_item_id,
            )
    return access_tokens


async def list_access_tokens_for_organization(db: AsyncSession, organization_id: uuid.UUID) -> list[str]:
    """Every connection's access token for workspace deletion, read before the
    rows go so they can be revoked at Plaid after the commit."""
    return _readable_access_tokens(await plaid_item_repo.list_for_organization(db, organization_id))


async def list_access_tokens_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[str]:
    """Every connection's access token for account deletion, read before the
    rows go so they can be revoked at Plaid after the commit."""
    return _readable_access_tokens(await plaid_item_repo.list_for_user_all_orgs(db, user_id))


async def revoke_access_tokens(access_tokens: list[str]) -> None:
    """Best effort: the person's data is already gone here; a failure is
    logged with Plaid's codes and the rest still run."""
    for access_token in access_tokens:
        await _remove_quietly(access_token, plaid_item_id=None)


async def _remove_quietly(access_token: str, *, plaid_item_id: str | None) -> None:
    try:
        await plaid_client.remove_item(access_token)
    except PlaidApiError as exc:
        if exc.error_code != PLAID_ERROR_ITEM_NOT_FOUND:
            logger.error(
                "Could not remove Plaid item %s: error_type=%s error_code=%s request_id=%s",
                plaid_item_id or "(deleted account)", exc.error_type, exc.error_code, exc.request_id,
            )
    except Exception:
        logger.exception("Could not remove Plaid item %s", plaid_item_id or "(deleted account)")


async def _get_owned(
    db: AsyncSession, item_id: uuid.UUID, *, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> PlaidItem:
    item = await plaid_item_repo.get_for_user(
        db, item_id=item_id, user_id=user_id, organization_id=organization_id,
    )
    if item is None:
        raise PlaidItemNotFoundError(str(item_id))
    return item

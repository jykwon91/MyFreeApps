"""Welcome-manual public share-link service.

Two audiences:
  * Owner-scoped (``enable_share`` / ``rotate_pin`` / ``renew_share`` /
    ``revoke_share``) —
    org-scoped like every other welcome-manual service, re-verifies the
    manual belongs to the caller's organization before touching it.
  * Public/unauthenticated (``get_public_gate`` / ``unlock_public``) — no
    organization context; the share token IS the lookup key.

Security notes:
  * ``share_pin`` is stored via ``EncryptedString`` (reversible Fernet
    ciphertext), never a one-way hash — the host needs to view/copy the
    current PIN in their editor to re-share it.
  * Guest-submitted PINs are verified with ``constant_time_equals``, so a
    timing side-channel can't narrow down correct digits one at a time.
  * Guessing is bounded in three layers, all counting wrong PINs only, so a
    guest reopening the guide with the right code (v1 re-prompts on every
    refresh) is never slowed:
      1. Per (manual, client network), persisted in
         ``welcome_manual_unlock_attempts``: ``SHARE_UNLOCK_MAX_ATTEMPTS``
         misses lock that network out of that manual for the window. This is
         what a guest who mistypes meets, and it locks out only them — keying
         on the manual alone let anyone holding the link (a former guest) keep
         every real guest out. The network is ``client_network_key`` (the IPv4
         address or IPv6 /64), from the ``X-Forwarded-For`` Caddy overwrites,
         so it can't be spoofed and rotating inside a /64 gains nothing. It is
         stored only as a keyed hash (``guide_unlock_network_digest``). A
         lockout is logged at WARNING with the manual id and a short prefix
         of that hash, never the address.
      2. Per client network across manuals: ``welcome_manual_unlock_limiter``
         (which also charges the IPv6 /48) stops one client sweeping guides.
      3. Per manual, across every network, for the life of the PIN:
         ``welcome_manuals.failed_unlock_count``. Layers 1 and 2 give each
         network its own budget, so someone with many networks (IPv6 /48s,
         residential proxies, a botnet) could otherwise guess without end.
         Once ``freeze_after`` misses add up (100 for a six-digit PIN, 25 for
         a four-digit one set before PINs grew), the share is frozen
         (``share_frozen_at``) and refuses every unlock, the right PIN too,
         until the host makes a new link (or code, which on a frozen share
         also gives a new link). The host's editor shows the share as paused
         and the host is emailed once (a tracked background task started after
         the freeze commits). A network that gets in takes back its misses
         since its last success (at most ``SHARE_FORGIVE_CAP`` per success,
         since guests can share an address with a guesser, and at most the
         PIN's ``forgive_budget`` in all, in ``forgiven_unlock_count``), so
         mostly failed guessing adds up; a success never resets the count.
         The bound: a PIN meets at most its freeze cap plus its refund budget
         in wrong PINs, 200 of 1,000,000 for six digits (50 of 10,000 for a
         four-digit PIN), however many networks guess.
         The tradeoff: anyone holding the link can pause the guide by guessing.
         That is bounded (it takes the whole cap), shown to the host, and ended
         by a new link, and it is the price of that bound.
    Every refusal (frozen, network locked out) is decided before the PIN is
    compared, so it says nothing about whether the PIN was right. The counts
    live in the database, so they hold across workers and restarts.
  * The PIN itself is never logged.
"""
from __future__ import annotations

import logging
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.constant_time import constant_time_equals
from platform_shared.core.tracked_task import spawn_tracked

from app.core.security import guide_unlock_network_digest
from app.core.welcome_manual_constants import (
    SHARE_PIN_LENGTH,
    SHARE_TOKEN_BYTES,
    SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS,
    SHARE_UNLOCK_LOG_NETWORK_PREFIX_LEN,
    SHARE_UNLOCK_MAX_ATTEMPTS,
)
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.welcome_manuals.welcome_manual import WelcomeManual
from app.models.welcome_manuals.welcome_manual_unlock_attempt import WelcomeManualUnlockAttempt
from app.repositories import (
    welcome_manual_place_repo,
    welcome_manual_repo,
    welcome_manual_section_field_repo,
    welcome_manual_section_image_repo,
    welcome_manual_section_repo,
    welcome_manual_unlock_attempt_repo,
)
from app.schemas.welcome_manuals.public_welcome_manual_place_response import (
    PublicWelcomeManualPlaceResponse,
)
from app.schemas.welcome_manuals.public_welcome_manual_response import (
    PublicWelcomeManualResponse,
)
from app.schemas.welcome_manuals.public_welcome_manual_section_field_response import (
    PublicWelcomeManualSectionFieldResponse,
)
from app.schemas.welcome_manuals.public_welcome_manual_section_image_response import (
    PublicWelcomeManualSectionImageResponse,
)
from app.schemas.welcome_manuals.public_welcome_manual_section_response import (
    PublicWelcomeManualSectionResponse,
)
from app.schemas.welcome_manuals.welcome_manual_section_image_response import (
    WelcomeManualSectionImageResponse,
)
from app.schemas.welcome_manuals.welcome_manual_share_response import (
    WelcomeManualShareResponse,
)
from app.services.welcome_manuals.section_image_response_builder import (
    attach_presigned_urls,
)
from app.services.welcome_manuals.welcome_manual_frozen_email import (
    send_share_frozen_email,
)
from app.services.welcome_manuals.welcome_manual_section_service import (
    ManualNotFoundError,  # noqa: F401 — re-exported for the route
)
from app.services.welcome_manuals.welcome_manual_unlock_policy import (
    failures_in_force,
    forgivable_misses,
    freeze_after,
    is_network_locked,
)

logger = logging.getLogger(__name__)


class ShareNotEnabledError(LookupError):
    """PATCH (rotate) was requested for a manual with no active share link."""


class IncorrectPinError(Exception):
    """The submitted PIN did not match (-> HTTP 401)."""


class ShareFrozenError(Exception):
    """Guessing froze the share; only a new link (or PIN) from the host revives it."""


def _generate_pin() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(SHARE_PIN_LENGTH))


def _share_response(manual: WelcomeManual) -> WelcomeManualShareResponse:
    assert manual.share_token is not None and manual.share_pin is not None
    return WelcomeManualShareResponse(
        share_token=manual.share_token,
        share_path=f"/guide/{manual.share_token}",
        share_pin=manual.share_pin,
        share_paused=manual.share_frozen_at is not None,
    )


async def enable_share(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
) -> WelcomeManualShareResponse:
    """Enable the public share link for a manual.

    Idempotent: a manual that's already shared returns its existing token +
    PIN unchanged rather than rotating them.

    Raises ManualNotFoundError: scope failure.
    """
    async with unit_of_work() as db:
        # Row-locked, like every write to the share, so it can't interleave
        # with a guest's unlock and leave a count behind for the new PIN.
        manual = await welcome_manual_repo.get_by_id(db, manual_id, organization_id, for_update=True)
        if manual is None:
            raise ManualNotFoundError(f"Welcome manual {manual_id} not found")

        if manual.share_token is not None:
            return _share_response(manual)
        return _share_response(await _issue_new_link(db, manual_id, organization_id))


async def rotate_pin(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
) -> WelcomeManualShareResponse:
    """Give a shared manual a new random PIN.

    Always server-generated: the freeze cap's odds assume a PIN drawn
    uniformly from all ``SHARE_PIN_LENGTH``-digit values. Every network's
    lockout, the manual's guess count and its refund budget start afresh, so a
    host can let a locked-out guest in with a new code. On a frozen share the
    link is replaced too, so the old link stays closed as the host was told
    (the same as ``renew_share``, since older phone builds offer only
    "new code"). An unfrozen share keeps its link.

    Raises:
        ManualNotFoundError: scope failure.
        ShareNotEnabledError: the manual is not currently shared.
    """
    async with unit_of_work() as db:
        manual = await welcome_manual_repo.get_by_id(db, manual_id, organization_id, for_update=True)
        if manual is None:
            raise ManualNotFoundError(f"Welcome manual {manual_id} not found")
        if manual.share_token is None:
            raise ShareNotEnabledError(f"Welcome manual {manual_id} is not shared")

        if manual.share_frozen_at is not None:
            return _share_response(await _issue_new_link(db, manual_id, organization_id))
        manual = await welcome_manual_repo.rotate_pin(
            db, manual_id, organization_id, share_pin=_generate_pin(),
        )
        await welcome_manual_unlock_attempt_repo.delete_for_manual(db, manual_id)
        return _share_response(manual)


async def renew_share(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
) -> WelcomeManualShareResponse:
    """Replace a shared manual's link and PIN in one step ("Make a new link").

    The old link stops resolving, the guess counts, refund budget and any
    freeze are cleared, and every network's attempts are dropped, all in one
    transaction under the manual's row lock, so the host never ends up with
    the link half replaced.

    Raises:
        ManualNotFoundError: scope failure.
        ShareNotEnabledError: the manual is not currently shared.
    """
    async with unit_of_work() as db:
        manual = await welcome_manual_repo.get_by_id(db, manual_id, organization_id, for_update=True)
        if manual is None:
            raise ManualNotFoundError(f"Welcome manual {manual_id} not found")
        if manual.share_token is None:
            raise ShareNotEnabledError(f"Welcome manual {manual_id} is not shared")
        return _share_response(await _issue_new_link(db, manual_id, organization_id))


async def _issue_new_link(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> WelcomeManual:
    """A new token and PIN with every count cleared; the caller holds the
    manual's row lock (``get_by_id(..., for_update=True)``) and found it."""
    manual = await welcome_manual_repo.set_share(
        db,
        manual_id,
        organization_id,
        share_token=secrets.token_urlsafe(SHARE_TOKEN_BYTES),
        share_pin=_generate_pin(),
    )
    if manual is None:
        raise ManualNotFoundError(f"Welcome manual {manual_id} not found")
    await welcome_manual_unlock_attempt_repo.delete_for_manual(db, manual_id)
    return manual


async def revoke_share(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
) -> None:
    """Revoke the share link — clears the token and PIN, and with them every
    guess count and a freeze.

    Raises ManualNotFoundError: scope failure.
    """
    async with unit_of_work() as db:
        manual = await welcome_manual_repo.get_by_id(db, manual_id, organization_id, for_update=True)
        if manual is None:
            raise ManualNotFoundError(f"Welcome manual {manual_id} not found")
        await welcome_manual_repo.clear_share(db, manual_id, organization_id)
        await welcome_manual_unlock_attempt_repo.delete_for_manual(db, manual_id)


async def get_public_gate(token: str) -> bool:
    """True iff an active (non-revoked, non-deleted, not frozen) share link
    exists for ``token``. Reveals nothing about the manual beyond existence —
    callers must not leak the title or any content before the PIN is verified.
    A frozen share reads as inactive: the guest needs a new link from the host.
    """
    async with AsyncSessionLocal() as db:
        manual = await welcome_manual_repo.get_by_share_token(db, token)
    return manual is not None and manual.share_pin is not None and manual.share_frozen_at is None


async def _public_response(token: str) -> PublicWelcomeManualResponse:
    """The guest-safe projection, read in its own session after the unlock commits.

    The image URLs are signed (which checks each object in storage) once the
    session is closed, so no lock or pooled connection is held meanwhile.
    """
    async with AsyncSessionLocal() as db:
        manual = await welcome_manual_repo.get_by_share_token(db, token)
        if manual is None or manual.share_pin is None:
            # Revoked between the unlock and this read.
            raise ManualNotFoundError("Share token not found")
        title = manual.title
        # SHARED SECTIONS ONLY. There is one share link per manual, so a
        # by-the-room manual would otherwise hand every visitor every room's
        # content — which room is whose, its door code, its parking space. Passing
        # ``room_id=None`` selects the sections with no room scope; on a
        # whole-property manual that is all of them, so nothing changes there.
        # Room-specific content reaches a guest through their own emailed PDF.
        sections = await welcome_manual_section_repo.list_for_room(db, manual.id, None)
        section_ids = [s.id for s in sections]
        images = await welcome_manual_section_image_repo.list_by_section_ids(db, section_ids)
        fields = await welcome_manual_section_field_repo.list_by_section_ids(db, section_ids)
        places = await welcome_manual_place_repo.list_by_manual(db, manual.id)

        section_rows = [(s.id, s.title, s.body) for s in sections]
        authed_images = [WelcomeManualSectionImageResponse.model_validate(img) for img in images]
        fields_by_section: dict[uuid.UUID, list[PublicWelcomeManualSectionFieldResponse]] = {}
        for field in fields:
            fields_by_section.setdefault(field.section_id, []).append(
                PublicWelcomeManualSectionFieldResponse(label=field.label, value=field.value),
            )
        place_responses = [PublicWelcomeManualPlaceResponse.model_validate(p) for p in places]

    signed = await attach_presigned_urls(authed_images)
    images_by_section: dict[uuid.UUID, list[PublicWelcomeManualSectionImageResponse]] = {}
    for image in signed:
        images_by_section.setdefault(image.section_id, []).append(
            PublicWelcomeManualSectionImageResponse(
                caption=image.caption,
                display_order=image.display_order,
                presigned_url=image.presigned_url,
                is_available=image.is_available,
            ),
        )

    section_responses = [
        PublicWelcomeManualSectionResponse(
            title=section_title,
            body=body,
            fields=fields_by_section.get(section_id, []),
            images=images_by_section.get(section_id, []),
        )
        for section_id, section_title, body in section_rows
    ]
    return PublicWelcomeManualResponse(
        title=title,
        sections=section_responses,
        places=place_responses,
    )


async def unlock_public(
    token: str,
    pin: str,
    client_network: str,
) -> PublicWelcomeManualResponse:
    """Verify a guest-submitted PIN and, on success, return the guest-safe
    manual projection.

    ``client_network`` is the caller's ``client_network_key`` (IPv4 address or
    IPv6 /64); only its keyed hash is stored. See the module docstring for the
    layers. Each refusal is decided before the PIN is compared, so a correct
    PIN is refused like a wrong one (no oracle), and only a real mismatch is
    counted. A wrong PIN counts against both the network and the manual in one
    transaction; the miss that freezes the share is still answered as a wrong
    PIN, and the host email is started after it commits.

    A frozen manual or locked-out network is refused from a plain read first,
    so a guesser can't keep queueing on the manual's row lock; the same checks
    are made again under the lock, which is what makes them exact.

    Raises:
        ManualNotFoundError: unknown token, or the manual's share was
            revoked (indistinguishable from unknown -> HTTP 404).
        ShareFrozenError: guessing froze the share.
        IncorrectPinError: the PIN did not match (-> HTTP 401).
        fastapi.HTTPException(429): ``client_network`` is currently locked out of the manual.

    Never logs the submitted or stored PIN, or the network's address.
    """
    network = guide_unlock_network_digest(client_network)
    async with unit_of_work() as db:
        now = datetime.now(timezone.utc)
        await _refuse_if_blocked(
            db, await welcome_manual_repo.get_by_share_token(db, token), network, now, for_update=False,
        )

        # Row-lock the manual for the verify path: every guess on this manual
        # serializes here, so the manual's count and the network's attempt row
        # are read, created and bumped by one transaction at a time. Two
        # concurrent guesses can't both read the same stale count (or both
        # insert the visitor's first row) and let extra guesses through.
        manual, share_pin, attempt = await _refuse_if_blocked(
            db,
            await welcome_manual_repo.get_by_share_token(db, token, for_update=True),
            network,
            now,
            for_update=True,
        )

        froze = locked_out = False
        unlocked = constant_time_equals(pin, share_pin)
        if unlocked:
            # Correct PIN — this network's misses were most likely a guest's
            # typos: take them back off the manual's count (capped, within the
            # PIN's refund budget), then forget them, so repeat visits with the
            # right code never trip a lockout.
            refund = forgivable_misses(
                attempt, share_pin=share_pin, already_forgiven=manual.forgiven_unlock_count,
            )
            await welcome_manual_repo.forgive_failed_unlocks(db, manual, refund)
            await welcome_manual_unlock_attempt_repo.reset_unlock_state(db, attempt)
        else:
            # Wrong PIN — record the failure and let the transaction COMMIT
            # it. Raising here would let ``unit_of_work`` roll back on the
            # exception, discarding the count and defeating the limits. The
            # raise happens below, after the write is committed.
            locked_out = await welcome_manual_unlock_attempt_repo.record_failed_unlock(
                db,
                manual.id,
                network,
                attempt,
                prior_failures=failures_in_force(attempt, now),
                max_attempts=SHARE_UNLOCK_MAX_ATTEMPTS,
                lockout_window_seconds=SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS,
                now=now,
            )
            froze = await welcome_manual_repo.record_failed_unlock(
                db, manual, freeze_after=freeze_after(share_pin), now=now,
            )
        manual_id, owner_id, title = manual.id, manual.user_id, manual.title

    if locked_out:
        # A keyed hash prefix: enough to tell repeat offenders apart in the
        # logs, never the address.
        logger.warning(
            "Welcome manual %s: network %s locked out after %d wrong PINs",
            manual_id,
            network[:SHARE_UNLOCK_LOG_NETWORK_PREFIX_LEN],
            SHARE_UNLOCK_MAX_ATTEMPTS,
        )
    if froze:
        # Decided under the lock, so exactly one guess sees ``froze``; started
        # after the commit so the email never announces a freeze that rolled
        # back. In the background, so the mail server's speed or failure can't
        # change the guest's answer (the mailer logs its own failures).
        logger.warning("Welcome manual %s share frozen after repeated wrong PINs", manual_id)
        spawn_tracked(
            send_share_frozen_email(manual_id=manual_id, user_id=owner_id, title=title),
            name=f"welcome-manual-frozen-email:{manual_id}",
        )
    if not unlocked:
        raise IncorrectPinError("Incorrect PIN")
    # Built after the commit, so the manual's row lock isn't held while the
    # images are checked in storage.
    return await _public_response(token)


async def _refuse_if_blocked(
    db: AsyncSession,
    manual: WelcomeManual | None,
    network: str,
    now: datetime,
    *,
    for_update: bool,
) -> tuple[WelcomeManual, str, WelcomeManualUnlockAttempt | None]:
    """Raise if this unlock must be refused before the PIN is looked at;
    otherwise return the manual, its PIN and the network's attempt row
    (``None`` if it has none). ``for_update`` locks that row; only after the
    manual's own row lock is held."""
    if manual is None or manual.share_pin is None:
        raise ManualNotFoundError("Share token not found")
    if manual.share_frozen_at is not None:
        raise ShareFrozenError("Share frozen")
    attempt = await welcome_manual_unlock_attempt_repo.get(db, manual.id, network, for_update=for_update)
    if is_network_locked(attempt, now):
        raise HTTPException(status_code=429, detail=RATE_LIMIT_GENERIC_DETAIL)
    return manual, manual.share_pin, attempt

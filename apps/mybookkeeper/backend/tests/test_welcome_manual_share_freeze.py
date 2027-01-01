"""The per-manual bound on guest-PIN guessing: the freeze.

The per-(manual, client network) lockout gives every network its own budget,
so the manual also counts wrong PINs from all networks together for the life
of its PIN and freezes the share at the cap. A network that gets in takes back
its misses since its last success, up to ``SHARE_FORGIVE_CAP``, within the PIN's
refund budget (``SHARE_FORGIVE_BUDGET``). These tests run
the real service on the in-memory SQLite session (patched in, as
test_welcome_manual_share_service does) and stop the host email at
``email_service.send_email``; the email runs as a tracked background task, so
each guess waits for it (``drain_tracked``) before the session is used again.
"""
from __future__ import annotations

import logging
import uuid
from collections.abc import AsyncIterator, Coroutine
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.tracked_task import drain_tracked

from app.core.security import guide_unlock_network_digest
from app.core.welcome_manual_constants import (
    SHARE_FORGIVE_BUDGET,
    SHARE_FORGIVE_BUDGET_SHORT_PIN,
    SHARE_FORGIVE_CAP,
    SHARE_FREEZE_AFTER_FAILURES,
    SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN,
    SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS,
    SHARE_UNLOCK_MAX_ATTEMPTS,
)
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.models.welcome_manuals.welcome_manual import WelcomeManual
from app.models.welcome_manuals.welcome_manual_unlock_attempt import WelcomeManualUnlockAttempt
from app.repositories.welcome_manuals import welcome_manual_repo
from app.schemas.welcome_manuals.welcome_manual_share_response import WelcomeManualShareResponse
from app.services.welcome_manuals import welcome_manual_service
from app.services.welcome_manuals import welcome_manual_share_service as service
from app.services.welcome_manuals.welcome_manual_unlock_policy import (
    failures_in_force,
    forgivable_misses,
    forgive_budget,
    freeze_after,
)

_SERVICE = "app.services.welcome_manuals.welcome_manual_share_service"
_EMAIL = "app.services.welcome_manuals.welcome_manual_frozen_email"


def _network(i: int) -> str:
    return f"10.0.{i // 256}.{i % 256}"


def _wrong(pin: str) -> str:
    zeros = "0" * len(pin)
    return zeros if pin != zeros else "1" * len(pin)


@asynccontextmanager
async def _real_service(db: AsyncSession) -> AsyncIterator[AsyncMock]:
    """The service and the host email on ``db``; yields the mocked mail sender."""

    @asynccontextmanager
    async def _session():
        yield db

    send = AsyncMock(return_value=True)
    with patch.multiple(_SERVICE, AsyncSessionLocal=_session, unit_of_work=_session), \
            patch.object(welcome_manual_service, "unit_of_work", _session), \
            patch(f"{_EMAIL}.AsyncSessionLocal", _session), \
            patch(f"{_EMAIL}.email_service.send_email", send):
        try:
            yield send
        finally:
            await drain_tracked()


async def _shared(db: AsyncSession, user: User, org: Organization, title: str = "Cabin Guide") -> tuple[WelcomeManual, WelcomeManualShareResponse]:
    manual = await welcome_manual_repo.create_manual(
        db, organization_id=org.id, user_id=user.id, property_id=None, title=title, intro_text=None,
    )
    await db.commit()
    enabled = await service.enable_share(org.id, user.id, manual.id)
    await db.commit()
    return manual, enabled


async def _guess_wrong(token: str, pin: str, network: str) -> None:
    with pytest.raises(service.IncorrectPinError):
        await service.unlock_public(token, _wrong(pin), network)
    await drain_tracked()


async def _reload(db: AsyncSession, manual: WelcomeManual) -> WelcomeManual:
    await db.refresh(manual)
    return manual


async def _attempt_rows(db: AsyncSession, manual: WelcomeManual) -> list[WelcomeManualUnlockAttempt]:
    result = await db.execute(
        select(WelcomeManualUnlockAttempt)
        .where(WelcomeManualUnlockAttempt.manual_id == manual.id)
        .execution_options(populate_existing=True)
    )
    return list(result.scalars())


async def _set(db: AsyncSession, manual: WelcomeManual, **values: object) -> None:
    await db.execute(update(WelcomeManual).where(WelcomeManual.id == manual.id).values(**values))
    await db.commit()


async def _expire_lockouts(db: AsyncSession, manual: WelcomeManual) -> None:
    """Move every network's lockout and misses a lockout window into the past."""
    long_ago = datetime.now(timezone.utc) - timedelta(seconds=SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS + 1)
    await db.execute(
        update(WelcomeManualUnlockAttempt)
        .where(WelcomeManualUnlockAttempt.manual_id == manual.id)
        .values(locked_until=long_ago, updated_at=long_ago)
    )
    await db.commit()


async def _count(db: AsyncSession, manual: WelcomeManual) -> int:
    return (await _reload(db, manual)).failed_unlock_count


class TestFreeze:
    @pytest.mark.asyncio
    async def test_many_networks_freeze_the_share_at_the_cap(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """One guess from each of many networks never trips a network's lockout,
        but together they freeze the share, and then even the right PIN fails."""
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org)
            for i in range(SHARE_FREEZE_AFTER_FAILURES):
                await _guess_wrong(enabled.share_token, enabled.share_pin, _network(i))

            with pytest.raises(service.ShareFrozenError):
                await service.unlock_public(enabled.share_token, enabled.share_pin, "203.0.113.7")
            assert await service.get_public_gate(enabled.share_token) is False

        manual = await _reload(db, manual)
        assert manual.failed_unlock_count == SHARE_FREEZE_AFTER_FAILURES
        assert manual.share_frozen_at is not None
        send.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_one_below_the_cap_still_unlocks(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - 2)
            await _guess_wrong(enabled.share_token, enabled.share_pin, _network(1))
            unlocked = await service.unlock_public(enabled.share_token, enabled.share_pin, _network(2))
        assert unlocked.title == manual.title
        send.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_frozen_share_refuses_right_and_wrong_pins_alike_and_counts_nothing(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """The freeze is checked before the PIN, so the answer says nothing about it."""
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, failed_unlock_count=7, share_frozen_at=datetime.now(timezone.utc))
            with patch(f"{_SERVICE}.constant_time_equals") as compare:
                for pin in (enabled.share_pin, _wrong(enabled.share_pin)):
                    with pytest.raises(service.ShareFrozenError):
                        await service.unlock_public(enabled.share_token, pin, CLIENT)
        compare.assert_not_called()
        manual = await _reload(db, manual)
        assert manual.failed_unlock_count == 7
        assert await _attempt_rows(db, manual) == []
        send.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_a_frozen_share_or_locked_network_is_refused_without_the_row_lock(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """A blocked guesser is turned away from a plain read, so they can't keep
        queueing on the manual's row lock ahead of real guests."""
        lookups: list[dict[str, object]] = []
        real_lookup = welcome_manual_repo.get_by_share_token

        async def lookup(*args: object, **kwargs: object) -> object:
            lookups.append(kwargs)
            return await real_lookup(*args, **kwargs)  # type: ignore[arg-type]

        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            with patch.object(welcome_manual_repo, "get_by_share_token", side_effect=lookup):
                with pytest.raises(HTTPException) as locked:
                    await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
                await _set(db, manual, share_frozen_at=datetime.now(timezone.utc))
                with pytest.raises(service.ShareFrozenError):
                    await service.unlock_public(enabled.share_token, enabled.share_pin, "203.0.113.7")
        assert locked.value.status_code == 429
        assert lookups == [{}, {}]

    @pytest.mark.asyncio
    async def test_host_is_emailed_once_per_freeze(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org, title="Lake House")
            await _set(db, manual, failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - 1)
            await _guess_wrong(enabled.share_token, enabled.share_pin, _network(1))
            for i in range(2, 5):
                with pytest.raises(service.ShareFrozenError):
                    await service.unlock_public(enabled.share_token, _wrong(enabled.share_pin), _network(i))

        send.assert_awaited_once()
        (to, subject, body), _ = send.await_args
        assert to == [test_user.email]
        assert "Lake House" in subject
        assert "Too many wrong codes were entered for your guide “Lake House”" in body
        assert "so we paused its share link. Make a new link to share it again." in body
        assert f"/welcome-manuals/{manual.id}" in body
        assert enabled.share_pin not in body
        assert enabled.share_token not in body

    @pytest.mark.asyncio
    async def test_a_new_freeze_after_a_new_pin_emails_again(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - 1)
            await _guess_wrong(enabled.share_token, enabled.share_pin, _network(1))
            rotated = await service.rotate_pin(test_org.id, test_user.id, manual.id)
            await db.commit()
            await _set(db, manual, failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - 1)
            await _guess_wrong(rotated.share_token, rotated.share_pin, _network(2))
        assert send.await_count == 2

    @pytest.mark.asyncio
    async def test_the_email_is_started_once_in_the_background_after_the_freeze(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Only the guess that froze the share starts the email, as a tracked
        task named for the manual; the guesses refused after it start nothing."""

        def _spawn(work: Coroutine[object, object, None], *, name: str) -> MagicMock:
            work.close()
            return MagicMock()

        spawn = MagicMock(side_effect=_spawn)
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - 1)
            with patch(f"{_SERVICE}.spawn_tracked", spawn):
                await _guess_wrong(enabled.share_token, enabled.share_pin, _network(1))
                for i in range(2, 4):
                    with pytest.raises(service.ShareFrozenError):
                        await service.unlock_public(enabled.share_token, _wrong(enabled.share_pin), _network(i))
        spawn.assert_called_once()
        assert spawn.call_args.kwargs == {"name": f"welcome-manual-frozen-email:{manual.id}"}
        send.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_a_mail_failure_leaves_the_answer_and_the_freeze(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db) as send:
            send.side_effect = RuntimeError("smtp down")
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - 1)
            await _guess_wrong(enabled.share_token, enabled.share_pin, _network(1))
        manual = await _reload(db, manual)
        assert manual.share_frozen_at is not None


class TestGuestsWhoGetInAreForgiven:
    @pytest.mark.asyncio
    async def test_a_networks_misses_come_off_the_manual_count_when_it_gets_in(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(3):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            for _ in range(2):
                await _guess_wrong(enabled.share_token, enabled.share_pin, OTHER)
            assert (await _reload(db, manual)).failed_unlock_count == 5

            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)

        manual = await _reload(db, manual)
        assert manual.failed_unlock_count == 2
        assert [row.network_hmac for row in await _attempt_rows(db, manual)] == [guide_unlock_network_digest(OTHER)]

    @pytest.mark.asyncio
    async def test_a_success_never_takes_the_count_below_zero_or_resets_it(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(2):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            await _set(db, manual, failed_unlock_count=1)
            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
            assert (await _reload(db, manual)).failed_unlock_count == 0

            await _guess_wrong(enabled.share_token, enabled.share_pin, OTHER)
            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
        assert (await _reload(db, manual)).failed_unlock_count == 1

    @pytest.mark.asyncio
    async def test_misses_that_locked_a_network_out_are_forgiven_once_it_gets_in(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """A guest who typos into a lockout, waits it out and then gets in takes
        back every miss, the lockout's too; another network's misses stay."""
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            with pytest.raises(HTTPException):
                await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
            await _expire_lockouts(db, manual)
            for _ in range(3):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            for _ in range(2):
                await _guess_wrong(enabled.share_token, enabled.share_pin, OTHER)
            (client_row,) = [
                row for row in await _attempt_rows(db, manual)
                if row.network_hmac == guide_unlock_network_digest(CLIENT)
            ]
            assert (client_row.failed_count, client_row.misses_since_success) == (3, 8)
            assert await _count(db, manual) == 10

            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
        assert await _count(db, manual) == 2

    @pytest.mark.asyncio
    async def test_forgiveness_is_capped(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """A guesser sharing an address with a guest takes back at most the cap."""
        misses = SHARE_FORGIVE_CAP + 2
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for i in range(misses):
                if i and i % SHARE_UNLOCK_MAX_ATTEMPTS == 0:
                    await _expire_lockouts(db, manual)
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            await _expire_lockouts(db, manual)
            assert await _count(db, manual) == misses

            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
        assert await _count(db, manual) == misses - SHARE_FORGIVE_CAP == 2
        assert await _attempt_rows(db, manual) == []

    @pytest.mark.asyncio
    async def test_a_guesser_who_never_gets_in_takes_nothing_back(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Lockouts expiring and other guests getting in forgive none of an
        attacker's misses."""
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(2):
                for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                    await _guess_wrong(enabled.share_token, enabled.share_pin, ATTACKER)
                await _expire_lockouts(db, manual)
            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
            await service.unlock_public(enabled.share_token, enabled.share_pin, OTHER)
        assert await _count(db, manual) == 2 * SHARE_UNLOCK_MAX_ATTEMPTS
        (row,) = await _attempt_rows(db, manual)
        assert row.network_hmac == guide_unlock_network_digest(ATTACKER)
        assert row.misses_since_success == 2 * SHARE_UNLOCK_MAX_ATTEMPTS

    @pytest.mark.asyncio
    async def test_refunds_stop_once_the_pins_budget_is_spent(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """A guesser sharing a network with a guest who keeps coming back with
        the right code is refunded only until the budget runs out; after that
        every miss sticks, so the wrong PINs one PIN can meet stay bounded."""
        per_round = SHARE_UNLOCK_MAX_ATTEMPTS - 1
        rounds_to_spend = SHARE_FORGIVE_BUDGET // per_round
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(rounds_to_spend + 2):
                for _ in range(per_round):
                    await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
                await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
        manual = await _reload(db, manual)
        assert manual.forgiven_unlock_count == SHARE_FORGIVE_BUDGET
        assert manual.failed_unlock_count == 2 * per_round
        # Every wrong PIN either still counts or was refunded.
        assert manual.failed_unlock_count + manual.forgiven_unlock_count == (rounds_to_spend + 2) * per_round

    @pytest.mark.asyncio
    async def test_the_last_refund_is_cut_to_what_is_left_of_the_budget(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, forgiven_unlock_count=SHARE_FORGIVE_BUDGET - 3)
            for _ in range(4):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
        manual = await _reload(db, manual)
        assert (manual.failed_unlock_count, manual.forgiven_unlock_count) == (1, SHARE_FORGIVE_BUDGET)

    def test_forgivable_misses(self) -> None:
        six = "654321"
        assert forgivable_misses(None, share_pin=six, already_forgiven=0) == 0
        assert forgivable_misses(
            WelcomeManualUnlockAttempt(misses_since_success=3), share_pin=six, already_forgiven=0,
        ) == 3
        assert forgivable_misses(
            WelcomeManualUnlockAttempt(misses_since_success=SHARE_FORGIVE_CAP + 5),
            share_pin=six,
            already_forgiven=0,
        ) == SHARE_FORGIVE_CAP
        assert forgivable_misses(
            WelcomeManualUnlockAttempt(misses_since_success=8),
            share_pin=six,
            already_forgiven=SHARE_FORGIVE_BUDGET - 2,
        ) == 2
        assert forgivable_misses(
            WelcomeManualUnlockAttempt(misses_since_success=8),
            share_pin=six,
            already_forgiven=SHARE_FORGIVE_BUDGET + 1,
        ) == 0
        assert forgivable_misses(
            WelcomeManualUnlockAttempt(misses_since_success=8),
            share_pin="4321",
            already_forgiven=SHARE_FORGIVE_BUDGET_SHORT_PIN - 1,
        ) == 1

    def test_the_budget_matches_the_freeze_cap(self) -> None:
        """So a PIN meets at most twice its freeze cap in wrong PINs."""
        assert forgive_budget("654321") == SHARE_FORGIVE_BUDGET == SHARE_FREEZE_AFTER_FAILURES
        assert forgive_budget("4321") == SHARE_FORGIVE_BUDGET_SHORT_PIN == SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN


class TestNewPinOrLinkStartsAfresh:
    @staticmethod
    async def _frozen_with_a_locked_network(
        db: AsyncSession, user: User, org: Organization,
    ) -> tuple[WelcomeManual, WelcomeManualShareResponse]:
        manual, enabled = await _shared(db, user, org)
        for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
            await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
        await _set(db, manual, share_frozen_at=datetime.now(timezone.utc))
        return manual, enabled

    @pytest.mark.asyncio
    async def test_rotating_the_pin_lifts_the_freeze_and_every_lockout(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """On a paused share a new code is a new link too: the old link stays
        closed, as the host's email and both apps say."""
        async with _real_service(db):
            manual, enabled = await self._frozen_with_a_locked_network(db, test_user, test_org)
            await _set(db, manual, forgiven_unlock_count=40)
            rotated = await service.rotate_pin(test_org.id, test_user.id, manual.id)
            await db.commit()
            manual = await _reload(db, manual)
            assert (manual.failed_unlock_count, manual.share_frozen_at, manual.forgiven_unlock_count) == (0, None, 0)
            assert await _attempt_rows(db, manual) == []
            assert rotated.share_paused is False
            assert rotated.share_token != enabled.share_token
            assert rotated.share_path == f"/guide/{rotated.share_token}"
            assert await service.get_public_gate(enabled.share_token) is False
            with pytest.raises(service.ManualNotFoundError):
                await service.unlock_public(enabled.share_token, rotated.share_pin, OTHER)
            # The guest who had locked themselves out gets in with the new link and code.
            unlocked = await service.unlock_public(rotated.share_token, rotated.share_pin, CLIENT)
        assert unlocked.title == manual.title

    @pytest.mark.asyncio
    async def test_rotating_an_unpaused_share_keeps_the_link(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            await _set(db, manual, forgiven_unlock_count=40)
            rotated = await service.rotate_pin(test_org.id, test_user.id, manual.id)
            await db.commit()
            manual = await _reload(db, manual)
            assert (manual.failed_unlock_count, manual.forgiven_unlock_count) == (0, 0)
            assert await _attempt_rows(db, manual) == []
            unlocked = await service.unlock_public(enabled.share_token, rotated.share_pin, CLIENT)
        assert rotated.share_token == enabled.share_token
        assert unlocked.title == manual.title

    @pytest.mark.asyncio
    async def test_renewing_replaces_the_link_and_code_and_clears_everything(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await self._frozen_with_a_locked_network(db, test_user, test_org)
            await _set(db, manual, forgiven_unlock_count=40)
            renewed = await service.renew_share(test_org.id, test_user.id, manual.id)
            await db.commit()
            manual = await _reload(db, manual)
            assert (manual.failed_unlock_count, manual.share_frozen_at, manual.forgiven_unlock_count) == (0, None, 0)
            assert await _attempt_rows(db, manual) == []
            assert renewed.share_paused is False
            assert renewed.share_token != enabled.share_token
            assert (manual.share_token, manual.share_pin) == (renewed.share_token, renewed.share_pin)
            assert await service.get_public_gate(enabled.share_token) is False
            with pytest.raises(service.ManualNotFoundError):
                await service.unlock_public(enabled.share_token, renewed.share_pin, OTHER)
            assert await service.get_public_gate(renewed.share_token) is True
            unlocked = await service.unlock_public(renewed.share_token, renewed.share_pin, CLIENT)
        assert unlocked.title == manual.title

    @pytest.mark.asyncio
    async def test_renewing_needs_a_shared_manual_in_the_callers_workspace(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, _ = await _shared(db, test_user, test_org)
            await service.revoke_share(test_org.id, test_user.id, manual.id)
            await db.commit()
            with pytest.raises(service.ShareNotEnabledError):
                await service.renew_share(test_org.id, test_user.id, manual.id)
            with pytest.raises(service.ManualNotFoundError):
                await service.renew_share(uuid.uuid4(), test_user.id, manual.id)

    @pytest.mark.asyncio
    async def test_revoking_clears_the_freeze_and_a_new_link_starts_clean(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await self._frozen_with_a_locked_network(db, test_user, test_org)
            await _set(db, manual, forgiven_unlock_count=40)
            await service.revoke_share(test_org.id, test_user.id, manual.id)
            await db.commit()
            manual = await _reload(db, manual)
            assert (manual.failed_unlock_count, manual.share_frozen_at, manual.forgiven_unlock_count) == (0, None, 0)
            assert await _attempt_rows(db, manual) == []

            fresh = await service.enable_share(test_org.id, test_user.id, manual.id)
            await db.commit()
            assert fresh.share_token != enabled.share_token
            assert await service.get_public_gate(fresh.share_token) is True
            unlocked = await service.unlock_public(fresh.share_token, fresh.share_pin, CLIENT)
        assert unlocked.title == manual.title

    @pytest.mark.asyncio
    async def test_setting_the_share_zeroes_the_count(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        manual = await welcome_manual_repo.create_manual(
            db, organization_id=test_org.id, user_id=test_user.id, property_id=None,
            title="Cabin Guide", intro_text=None,
        )
        manual.failed_unlock_count = 9
        manual.share_frozen_at = datetime.now(timezone.utc)
        manual.forgiven_unlock_count = 40
        await db.commit()
        await welcome_manual_repo.set_share(
            db, manual.id, test_org.id, share_token="tok-new", share_pin="123456",
        )
        await db.commit()
        manual = await _reload(db, manual)
        assert (manual.failed_unlock_count, manual.share_frozen_at, manual.forgiven_unlock_count) == (0, None, 0)

    @pytest.mark.asyncio
    async def test_deleting_the_manual_drops_its_attempt_rows(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Soft delete keeps the manual's row, so the cascade doesn't fire; the
        service drops the rows in the same transaction."""
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            await _guess_wrong(enabled.share_token, enabled.share_pin, OTHER)
            assert len(await _attempt_rows(db, manual)) == 2
            await welcome_manual_service.soft_delete_manual(test_org.id, test_user.id, manual.id)
            await db.commit()
            assert await _attempt_rows(db, manual) == []
            assert await service.get_public_gate(enabled.share_token) is False


class TestLockoutIsLogged:
    @pytest.mark.asyncio
    async def test_a_network_locked_out_is_logged_once_without_its_address(
        self, db: AsyncSession, test_user: User, test_org: Organization, caplog: pytest.LogCaptureFixture,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            with caplog.at_level(logging.WARNING, logger=_SERVICE):
                for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS - 1):
                    await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
                assert [r for r in caplog.records if r.name == _SERVICE] == []
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
                with pytest.raises(HTTPException):
                    await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)

        (record,) = [r for r in caplog.records if r.name == _SERVICE]
        message = record.getMessage()
        digest = guide_unlock_network_digest(CLIENT)
        assert record.levelno == logging.WARNING
        assert str(manual.id) in message
        assert f"network {digest[:8]} " in message
        assert digest not in message
        assert CLIENT not in message
        assert enabled.share_pin not in message


class TestShortPinsSetBeforeTheLengthGrew:
    @pytest.mark.asyncio
    async def test_a_stored_four_digit_pin_still_unlocks(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, share_pin="4321")
            await _guess_wrong(enabled.share_token, "4321", CLIENT)
            unlocked = await service.unlock_public(enabled.share_token, "4321", OTHER)
        assert unlocked.title == manual.title

    @pytest.mark.asyncio
    async def test_a_four_digit_pin_freezes_at_the_smaller_cap(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db) as send:
            manual, enabled = await _shared(db, test_user, test_org)
            await _set(db, manual, share_pin="4321")
            for i in range(SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN):
                await _guess_wrong(enabled.share_token, "4321", _network(i))
            with pytest.raises(service.ShareFrozenError):
                await service.unlock_public(enabled.share_token, "4321", "203.0.113.7")
        send.assert_awaited_once()

    def test_freeze_cap_follows_the_pin_length(self) -> None:
        assert freeze_after("4321") == SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN == 25
        assert freeze_after("654321") == SHARE_FREEZE_AFTER_FAILURES == 100


class TestStaleNetworkMisses:
    @pytest.mark.asyncio
    async def test_misses_a_lockout_window_old_no_longer_count_toward_the_lockout_but_are_still_forgiven(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        async with _real_service(db):
            manual, enabled = await _shared(db, test_user, test_org)
            for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS - 1):
                await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            long_ago = datetime.now(timezone.utc) - timedelta(seconds=SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS + 1)
            await db.execute(
                update(WelcomeManualUnlockAttempt)
                .where(WelcomeManualUnlockAttempt.manual_id == manual.id)
                .values(updated_at=long_ago)
            )
            await db.commit()

            await _guess_wrong(enabled.share_token, enabled.share_pin, CLIENT)
            (row,) = await _attempt_rows(db, manual)
            assert (row.failed_count, row.locked_until) == (1, None)
            assert row.misses_since_success == SHARE_UNLOCK_MAX_ATTEMPTS
            # They still count against the manual until the network gets in...
            assert await _count(db, manual) == SHARE_UNLOCK_MAX_ATTEMPTS
            # ...which takes them all back: forgiveness doesn't expire with the window.
            await service.unlock_public(enabled.share_token, enabled.share_pin, CLIENT)
        assert await _count(db, manual) == 0

    def test_failures_in_force(self) -> None:
        now = datetime.now(timezone.utc)
        recent = WelcomeManualUnlockAttempt(failed_count=3, updated_at=now - timedelta(seconds=60))
        stale = WelcomeManualUnlockAttempt(
            failed_count=3, updated_at=now - timedelta(seconds=SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS),
        )
        assert failures_in_force(None, now) == 0
        assert failures_in_force(recent, now) == 3
        assert failures_in_force(stale, now) == 0


CLIENT = "198.51.100.10"
OTHER = "2001:db8:1:2::/64"
ATTACKER = "192.0.2.66"

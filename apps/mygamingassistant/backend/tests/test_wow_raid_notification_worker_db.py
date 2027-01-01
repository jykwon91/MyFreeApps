"""Raid notification worker against real Postgres with a fake Discord.

Discord REST is an ``httpx.MockTransport`` behind a patched
``rest.make_rest_client``.  Most tests run inside the SAVEPOINT-bound ``db``
session (``bound_unit_of_work``); the concurrency test commits for real on
separate connections and cleans up after itself.

Every timestamp is in 2001 so ``claim_due`` can never pick up a real row
that happens to be sitting in the shared local test database.
"""
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import pytest
from platform_shared.services.discord import DiscordRestClient
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.core import raid_delivery_constants, scheduler_constants
from app.core.raid_delivery_constants import IN_DOUBT_RETRY_DELAY, NONCE_DEDUPE_WINDOW
from app.core.config import settings
from app.models.wow.wow_raid_event import WowRaidEvent
from app.models.wow.wow_raid_guild import WowRaidGuild
from app.models.wow.wow_raid_notification import MAX_ATTEMPTS, WowRaidNotification
from app.repositories.wow import (
    wow_raid_event_repo,
    wow_raid_guild_repo,
    wow_raid_member_pref_repo,
    wow_raid_notification_delivery_repo,
    wow_raid_notification_repo,
    wow_raid_signup_repo,
)
from app.services.discord import raid_notifications, rest
from app.services.wow import raid_notification_delivery, raid_notification_worker
from app.services.wow.raid_notification_worker import process_due_notifications

_NOW = datetime(2001, 3, 1, 12, 0, tzinfo=timezone.utc)
CHANNEL = "4242"
PING_ROLE = "777"
SIGNUP_MESSAGE = "9001"


@dataclass
class Call:
    method: str
    path: str
    body: dict[str, Any] | None


@dataclass
class FakeDiscord:
    calls: list[Call] = field(default_factory=list)
    # (method, path) → queued (status, body) responses; consumed first.
    queued: dict[tuple[str, str], list[tuple[int, dict[str, Any]]]] = field(default_factory=dict)
    # (method, path) → response returned every time (after the queue).
    always: dict[tuple[str, str], tuple[int, dict[str, Any]]] = field(default_factory=dict)
    # (method, path) → errors raised instead of a response; consumed in order.
    # ``(exc, True)`` makes the message first, then loses the response.
    errors: dict[tuple[str, str], list[tuple[Exception, bool]]] = field(default_factory=dict)
    delay_s: float = 0.0
    # Like Discord, a repeated ``nonce`` with ``enforce_nonce`` returns the
    # message it made — only while that message is younger than nonce_window
    # by the test's clock (``now``; None = always).
    now: datetime | None = None
    nonce_window: timedelta = timedelta(minutes=3)
    # Messages Discord actually made: (path, nonce, id, made at).
    created: list[tuple[str, str | None, str, datetime | None]] = field(default_factory=list)
    # When set, the first message POST waits for ``release`` after setting ``arrived``.
    hold_first_post: bool = False
    arrived: asyncio.Event = field(default_factory=asyncio.Event)
    release: asyncio.Event = field(default_factory=asyncio.Event)
    _next_id: int = 0

    async def handler(self, request: httpx.Request) -> httpx.Response:
        if self.delay_s:
            await asyncio.sleep(self.delay_s)
        path = request.url.path.removeprefix("/api/v10")
        body = json.loads(request.content) if request.content else None
        self.calls.append(Call(request.method, path, body))
        key = (request.method, path)
        if self.hold_first_post and request.method == "POST" and path.endswith("/messages") and not self.arrived.is_set():
            self.arrived.set()
            await self.release.wait()
        if self.errors.get(key):
            exc, made = self.errors[key].pop(0)
            if made:
                self._make(path, body)
            raise exc
        if self.queued.get(key):
            status, payload = self.queued[key].pop(0)
            return httpx.Response(status, json=payload)
        if key in self.always:
            status, payload = self.always[key]
            return httpx.Response(status, json=payload)
        if key == ("POST", "/users/@me/channels"):
            assert body is not None
            return httpx.Response(200, json={"id": f"dm-{body['recipient_id']}"})
        return httpx.Response(200, json={"id": self._make(path, body)})

    def _make(self, path: str, body: dict[str, Any] | None) -> str:
        nonce = body.get("nonce") if body and body.get("enforce_nonce") else None
        for made_path, made_nonce, message_id, made_at in self.created:
            fresh = self.now is None or made_at is None or self.now - made_at <= self.nonce_window
            if nonce is not None and (made_path, made_nonce) == (path, nonce) and fresh:
                return message_id
        self._next_id += 1
        message_id = f"m{self._next_id}"
        self.created.append((path, nonce, message_id, self.now))
        return message_id

    def posts(self, channel_id: str) -> list[Call]:
        return [c for c in self.calls if c.method == "POST" and c.path == f"/channels/{channel_id}/messages"]

    def messages(self, channel_id: str) -> list[str]:
        """Ids of the messages Discord made in *channel_id* (requests deduped by nonce don't count)."""
        return [m for path, _, m, _ in self.created if path == f"/channels/{channel_id}/messages"]


@pytest.fixture
def fake_discord(monkeypatch: pytest.MonkeyPatch) -> FakeDiscord:
    fake = FakeDiscord()

    async def _no_sleep(_seconds: float) -> None:
        return None

    def _factory(*, max_rate_limit_wait_s: float | None = None) -> DiscordRestClient:
        return DiscordRestClient(
            "test-bot-token",
            transport=httpx.MockTransport(fake.handler),
            sleep=_no_sleep,
            max_rate_limit_wait_s=max_rate_limit_wait_s,
        )

    monkeypatch.setattr(rest, "make_rest_client", _factory)
    monkeypatch.setattr(settings, "discord_enabled", True)
    return fake


async def _raid(
    db: AsyncSession,
    *,
    starts_at: datetime,
    raid_key: str = "onyxia",
    size: int = 10,
    status: str = "scheduled",
    guild_discord_id: str = "5150",
) -> WowRaidEvent:
    guild = await wow_raid_guild_repo.upsert_config(
        db, discord_guild_id=guild_discord_id, raid_channel_id=CHANNEL, ping_role_id=PING_ROLE,
    )
    event = await wow_raid_event_repo.create(
        db, guild_id=guild.id, raid_key=raid_key, starts_at=starts_at, size_cap=size,
        channel_id=CHANNEL, created_by_user_id="1", status=status,
    )
    await wow_raid_event_repo.set_message_id(db, event, SIGNUP_MESSAGE)
    return event


async def _signup(
    db: AsyncSession, event: WowRaidEvent, user_id: str, status: str = "confirmed",
    wow_class: str | None = "priest", role: str | None = "healer", spec: str | None = None,
) -> None:
    await wow_raid_signup_repo.upsert_signup(
        db, event_id=event.id, discord_user_id=user_id, display_name=f"P{user_id}",
        status=status, wow_class=wow_class, role=role, spec=spec,
    )


async def _row(
    db: AsyncSession, event: WowRaidEvent, kind: str, due_at: datetime, target: str | None = None
) -> WowRaidNotification:
    row = WowRaidNotification(event_id=event.id, kind=kind, due_at=due_at, target_user_id=target)
    db.add(row)
    await db.flush()
    return row


async def _rows(db: AsyncSession, event: WowRaidEvent) -> list[WowRaidNotification]:
    result = await db.execute(
        select(WowRaidNotification)
        .where(WowRaidNotification.event_id == event.id)
        .execution_options(populate_existing=True)
    )
    return list(result.scalars().all())


def _starts_for_round(round_due_at: datetime) -> datetime:
    """The pull time whose consumables round (24h before, the default) opens at *round_due_at*."""
    return round_due_at + timedelta(hours=24)


# ---------------------------------------------------------------------------
# Channel posts
# ---------------------------------------------------------------------------


async def test_nudge_sent_once_with_role_ping(bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=47, minutes=59))
    await _signup(db, event, "10", role="dps", wow_class="rogue")
    nudge = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))

    stats = await process_due_notifications(now=_NOW)
    assert stats.sent == 1

    [post] = fake_discord.posts(CHANNEL)
    assert post.body is not None
    assert post.body["content"].startswith(f"<@&{PING_ROLE}> **Onyxia's Lair is <t:")
    assert "1 of 10 confirmed. Still need: **2 tanks, 3 healers**. 9 spots open." in post.body["content"]
    assert f"[Sign up](https://discord.com/channels/5150/{CHANNEL}/{SIGNUP_MESSAGE})" in post.body["content"]
    assert post.body["allowed_mentions"] == {"parse": [], "roles": [PING_ROLE]}
    assert post.body["enforce_nonce"] is True and len(post.body["nonce"]) <= 25

    await db.refresh(nudge)
    assert nudge.sent_at is not None and nudge.last_error is None
    assert nudge.delivered_message_ids == fake_discord.messages(CHANNEL)
    assert nudge.send_started_at is None

    again = await process_due_notifications(now=_NOW + timedelta(minutes=5))
    assert again.claimed == 0
    assert len(fake_discord.posts(CHANNEL)) == 1


async def test_nudge_pings_the_roles_picked_for_the_raid(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=47, minutes=59))
    event.mention_role_ids = ["11", "12"]  # create preview → More options → Mentions
    await _signup(db, event, "10", role="dps", wow_class="rogue")
    await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))

    stats = await process_due_notifications(now=_NOW)
    assert stats.sent == 1

    [post] = fake_discord.posts(CHANNEL)
    assert post.body is not None
    assert post.body["content"].startswith("<@&11> <@&12> **Onyxia's Lair is <t:")
    assert post.body["allowed_mentions"] == {"parse": [], "roles": ["11", "12"]}


async def test_ready_check_mentions_seated_players_only(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(minutes=55))
    await _signup(db, event, "21")
    await _signup(db, event, "22", status="late")
    await _signup(db, event, "23", status="tentative")
    await _signup(db, event, "24", status="bench")
    await _row(db, event, "ready_check", _NOW - timedelta(minutes=5))

    await process_due_notifications(now=_NOW)

    [post] = fake_discord.posts(CHANNEL)
    assert post.body is not None
    assert post.body["content"].startswith("**Ready check — Onyxia's Lair starts <t:")
    assert post.body["allowed_mentions"] == {"parse": [], "users": ["21", "22"]}
    assert "<@&" not in post.body["content"]


# ---------------------------------------------------------------------------
# Consumables DMs + the 50007 fallback
# ---------------------------------------------------------------------------


async def test_a_dungeon_run_gets_the_plain_reminder_not_a_raid_checklist(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    round_due = _NOW - timedelta(minutes=1)
    event = await _raid(db, starts_at=_starts_for_round(round_due), raid_key="stratholme", size=5)
    await _signup(db, event, "31")
    await _row(db, event, "consumables_reminder", round_due)

    await process_due_notifications(now=_NOW)

    [dm] = fake_discord.posts("dm-31")
    assert dm.body is not None and not dm.body.get("embeds")
    assert "starts <t:" in dm.body["content"] and "checklist" not in dm.body["content"]


async def test_consumables_dms_and_single_fallback_post(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    round_due = _NOW - timedelta(minutes=1)
    event = await _raid(db, starts_at=_starts_for_round(round_due))
    await _signup(db, event, "31")                                            # priest healer → checklist
    await _signup(db, event, "38", wow_class="druid", role="dps", spec="balance")  # spec → spec title
    await _signup(db, event, "32", status="tentative", wow_class="mage", role="dps")  # DMs closed
    await _signup(db, event, "33", status="late", wow_class=None, role=None)  # no class → generic DM
    await _signup(db, event, "34", status="absence")                          # not DMed
    await _signup(db, event, "35")                                            # opted out
    await _signup(db, event, "36", wow_class="warrior", role="tank")          # DMs closed
    await _signup(db, event, "37", status="queued")                           # not DMed
    await _signup(db, event, "39", status="bench")                            # not DMed
    guild_id = event.guild_id
    await wow_raid_member_pref_repo.upsert(db, guild_id=guild_id, discord_user_id="35", dm_opt_out=True)
    for blocked in ("32", "36"):
        fake_discord.always[("POST", f"/channels/dm-{blocked}/messages")] = (
            403, {"code": 50007, "message": "Cannot send messages to this user"},
        )
    trigger = await _row(db, event, "consumables_reminder", round_due)

    first = await process_due_notifications(now=_NOW)
    assert first.undeliverable == 2
    rows = await _rows(db, event)
    assert {r.target_user_id for r in rows if r.target_user_id} == {"31", "32", "33", "36", "38"}
    assert {r.due_at for r in rows if r.kind == "consumables_reminder"} == {round_due}

    dm_31 = fake_discord.posts("dm-31")
    assert len(dm_31) == 1 and dm_31[0].body is not None
    [embed] = dm_31[0].body["embeds"]
    assert embed["title"] == "Onyxia's Lair tomorrow — Priest (Healer)"
    assert "*Classic advice, which may differ in Forever.*" in embed["description"]
    assert {f["name"] for f in embed["fields"]} <= {"Essential", "Recommended", "Tryhard"}
    assert "wowhead" not in str(embed).lower()
    assert " — " in embed["fields"][0]["value"]
    assert embed["footer"]["text"] == "To stop these DMs, use /raid prefs dm_reminders:false"

    [balance] = fake_discord.posts("dm-38")
    assert balance.body is not None and balance.body["embeds"][0]["title"] == "Onyxia's Lair tomorrow — Balance Druid"

    [generic] = fake_discord.posts("dm-33")
    assert generic.body is not None and "/raid prefs" in generic.body["content"]
    for not_dmed in ("34", "35", "37", "39"):
        assert not fake_discord.posts(f"dm-{not_dmed}"), not_dmed
    assert not fake_discord.posts(CHANNEL)  # fallback waits for its due time

    await process_due_notifications(now=_NOW + timedelta(minutes=3))
    [fallback] = fake_discord.posts(CHANNEL)
    assert fallback.body is not None
    assert fallback.body["content"] == (
        "I couldn't DM <@32> <@36>. Open DMs from this server to get reminders, or use `/raid prefs`."
    )
    assert fallback.body["allowed_mentions"] == {"parse": [], "users": ["32", "36"]}

    # Later ticks and a re-run of the fan-out never post or DM again.
    await process_due_notifications(now=_NOW + timedelta(minutes=10))
    again = await wow_raid_notification_repo.schedule_user_rows(
        db, event_id=event.id, kind="consumables_reminder", due_at=trigger.due_at, user_ids=["31", "32"],
    )
    assert again == 0
    await process_due_notifications(now=_NOW + timedelta(minutes=20))
    assert len(fake_discord.posts(CHANNEL)) == 1
    assert len(fake_discord.posts("dm-31")) == 1
    assert all(row.sent_at is not None for row in await _rows(db, event))


async def test_fallback_waits_for_pending_dms(bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord) -> None:
    db = bound_unit_of_work
    round_due = _NOW - timedelta(minutes=5)
    event = await _raid(db, starts_at=_starts_for_round(round_due))
    await _signup(db, event, "41")
    await _signup(db, event, "42")
    fake_discord.always[("POST", "/channels/dm-41/messages")] = (403, {"code": 50007, "message": "closed"})
    fake_discord.queued[("POST", "/channels/dm-42/messages")] = [(503, {"message": "busy"})]
    await _row(db, event, "consumables_reminder", round_due)

    # 41 blocked, 42 failed once (backs off 1 min) → the already-due fallback waits.
    first = await process_due_notifications(now=_NOW)
    assert first.deferred == 1 and not fake_discord.posts(CHANNEL)
    assert (await process_due_notifications(now=_NOW + timedelta(seconds=30))).claimed == 0

    await process_due_notifications(now=_NOW + timedelta(minutes=2))  # 42 retried OK, fallback posts
    [fallback] = fake_discord.posts(CHANNEL)
    assert fallback.body is not None and fallback.body["allowed_mentions"]["users"] == ["41"]
    assert len(fake_discord.posts("dm-42")) == 2


# ---------------------------------------------------------------------------
# Late consumables DMs (players eligible after the round opened)
# ---------------------------------------------------------------------------


async def test_late_signups_get_one_dm_and_earlier_players_none_extra(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    round_due = _NOW - timedelta(minutes=1)
    event = await _raid(db, starts_at=_starts_for_round(round_due))
    await _signup(db, event, "51")
    await _row(db, event, "consumables_reminder", round_due)
    await process_due_notifications(now=_NOW)
    await process_due_notifications(now=_NOW + timedelta(minutes=3))  # fallback: every DM delivered

    # Two hours on: a new signup, a queued player, a tentative one with DMs closed.
    later = _NOW + timedelta(hours=2)
    await _signup(db, event, "52")
    await _signup(db, event, "53", status="queued")
    await _signup(db, event, "54", status="tentative")
    fake_discord.always[("POST", "/channels/dm-54/messages")] = (403, {"code": 50007, "message": "closed"})
    stats = await process_due_notifications(now=later)
    assert (stats.late_dms, stats.sent, stats.undeliverable) == (2, 1, 1)

    await _signup(db, event, "53", status="confirmed")  # moved up from the queue
    assert (await process_due_notifications(now=later + timedelta(minutes=1))).late_dms == 1
    assert (await process_due_notifications(now=later + timedelta(minutes=10))).late_dms == 0

    for user_id in ("51", "52", "53", "54"):
        assert len(fake_discord.posts(f"dm-{user_id}")) == 1, user_id
    assert not fake_discord.posts(CHANNEL)  # the round's one fallback already ran
    dm_rows = [r for r in await _rows(db, event) if r.target_user_id]
    assert len(dm_rows) == 4 and {r.due_at for r in dm_rows} == {round_due}


async def test_raid_posted_inside_the_window_dms_each_signup(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=10))
    guild = await db.get(WowRaidGuild, event.guild_id)
    assert guild is not None
    # Posted 10h out: the 24h trigger is already past, so only the ready check is scheduled.
    await wow_raid_notification_repo.schedule_for_event(
        db, event_id=event.id, starts_at=event.starts_at, guild_settings=guild.settings, now=_NOW
    )
    assert [r.kind for r in await _rows(db, event)] == ["ready_check"]
    await _signup(db, event, "61")
    await _signup(db, event, "62", status="late")
    await _signup(db, event, "63", status="absence")
    await _signup(db, event, "64")
    await wow_raid_member_pref_repo.upsert(db, guild_id=guild.id, discord_user_id="64", dm_opt_out=True)

    assert (await process_due_notifications(now=_NOW)).late_dms == 2
    assert len(fake_discord.posts("dm-61")) == 1 and len(fake_discord.posts("dm-62")) == 1
    assert not fake_discord.posts("dm-63") and not fake_discord.posts("dm-64")

    # Switching DMs back on gets the checklist on the next run.
    await wow_raid_member_pref_repo.upsert(db, guild_id=guild.id, discord_user_id="64", dm_opt_out=False)
    assert (await process_due_notifications(now=_NOW + timedelta(minutes=1))).late_dms == 1
    assert len(fake_discord.posts("dm-64")) == 1
    assert not fake_discord.posts(CHANNEL)


async def test_no_late_dms_before_the_round_opens_or_in_the_last_hour(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    too_early = await _raid(db, starts_at=_NOW + timedelta(hours=25))
    too_close = await _raid(db, starts_at=_NOW + timedelta(minutes=59), guild_discord_id="5153")
    for event in (too_early, too_close):
        await _signup(db, event, "71")

    stats = await process_due_notifications(now=_NOW)
    assert stats.late_dms == 0 and fake_discord.calls == []
    assert await _rows(db, too_early) == [] and await _rows(db, too_close) == []


async def test_time_edit_dms_again_and_skips_rows_for_the_old_time(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    old_round = _NOW - timedelta(hours=3)
    event = await _raid(db, starts_at=_starts_for_round(old_round))
    await _signup(db, event, "81")
    await process_due_notifications(now=_NOW)
    assert len(fake_discord.posts("dm-81")) == 1

    # The pull moves 30 minutes later.  A row a concurrent run scheduled for
    # the old time (it read the event before the edit) must not be sent.
    event.starts_at += timedelta(minutes=30)
    await wow_raid_notification_repo.cancel_pending_for_event(db, event.id)
    stale = await _row(db, event, "consumables_reminder", old_round, target="82")
    await _signup(db, event, "82")

    stats = await process_due_notifications(now=_NOW + timedelta(minutes=1))
    assert (stats.late_dms, stats.sent, stats.skipped) == (2, 2, 1)
    await db.refresh(stale)
    assert stale.last_error == "skipped: raid time changed"
    second = fake_discord.posts("dm-81")[1]
    assert f"<t:{int(event.starts_at.timestamp())}" in json.dumps(second.body)
    assert len(fake_discord.posts("dm-82")) == 1


# ---------------------------------------------------------------------------
# Retries
# ---------------------------------------------------------------------------


async def test_429_and_5xx_back_off_then_give_up(bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    route = ("POST", f"/channels/{CHANNEL}/messages")
    fake_discord.queued[route] = [(429, {"retry_after": 0.01, "global": False})] * 3
    fake_discord.always[route] = (503, {"message": "upstream"})

    moment = _NOW
    for attempt in range(1, MAX_ATTEMPTS + 1):
        stats = await process_due_notifications(now=moment)
        assert stats.failed == 1
        await db.refresh(row)
        assert row.attempts == attempt
        assert row.claimed_at is None
        if attempt < MAX_ATTEMPTS:
            assert row.sent_at is None
            assert row.next_attempt_at is not None and row.next_attempt_at > moment
            # Backoff respected: an immediate re-run claims nothing.
            assert (await process_due_notifications(now=moment)).claimed == 0
            moment = row.next_attempt_at
    assert row.sent_at is not None  # given up
    assert row.last_error == "discord status=503 code=None"
    assert (await process_due_notifications(now=moment + timedelta(hours=1))).claimed == 0


# ---------------------------------------------------------------------------
# Delivery: a crash after the send, a lost response, chunks
# ---------------------------------------------------------------------------


def _crash_once_in_bookkeeping(monkeypatch: pytest.MonkeyPatch) -> None:
    """The process dies after Discord made the message, before the row says so."""
    real_record = raid_notification_worker._record
    crashed = False

    async def record(*args: Any, **kwargs: Any) -> None:
        nonlocal crashed
        if not crashed:
            crashed = True
            raise RuntimeError("worker killed")
        await real_record(*args, **kwargs)

    monkeypatch.setattr(raid_notification_worker, "_record", record)


async def test_crash_after_send_is_not_posted_again_inside_the_nonce_window(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    _crash_once_in_bookkeeping(monkeypatch)

    fake_discord.now = _NOW
    await process_due_notifications(now=_NOW)
    await db.refresh(row)
    assert row.sent_at is None and row.send_started_at == _NOW  # in doubt
    [made] = fake_discord.messages(CHANNEL)

    # A live send holds the claim for the send lease.
    assert (await process_due_notifications(now=_NOW + timedelta(seconds=10))).claimed == 0

    retry_at = _NOW + timedelta(minutes=1)
    fake_discord.now = retry_at
    stats = await process_due_notifications(now=retry_at)
    assert stats.sent == 1
    first, second = fake_discord.posts(CHANNEL)
    assert first.body is not None and second.body is not None
    assert second.body["nonce"] == first.body["nonce"] and second.body["enforce_nonce"] is True
    assert fake_discord.messages(CHANNEL) == [made]  # Discord returned the first message
    await db.refresh(row)
    assert row.sent_at is not None and row.send_started_at is None
    assert row.delivered_message_ids == [made]


@pytest.mark.parametrize("found_after", [timedelta(minutes=2, seconds=30), timedelta(minutes=15)])
async def test_crash_after_send_found_late_is_closed_not_re_sent(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch,
    found_after: timedelta,
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    _crash_once_in_bookkeeping(monkeypatch)

    fake_discord.now = _NOW
    await process_due_notifications(now=_NOW)
    assert len(fake_discord.posts(CHANNEL)) == 1

    # Back after the nonce window (15 min: the old stale-claim reclaim).
    late = _NOW + found_after
    fake_discord.now = late
    stats = await process_due_notifications(now=late)
    assert stats.delivery_unknown == 1 and stats.sent == 0
    assert len(fake_discord.posts(CHANNEL)) == 1  # no second request at all
    await db.refresh(row)
    assert row.sent_at is not None and row.send_started_at is None
    assert row.last_error == f"delivery_unknown: chunk 0 attempted {_NOW.isoformat()}"
    assert (await process_due_notifications(now=late + timedelta(hours=1))).claimed == 0


async def test_lost_response_is_retried_soon_with_the_same_nonce(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    route = ("POST", f"/channels/{CHANNEL}/messages")
    fake_discord.errors[route] = [(httpx.ReadTimeout("response lost"), True)]

    fake_discord.now = _NOW
    stats = await process_due_notifications(now=_NOW)
    assert stats.failed == 1
    await db.refresh(row)
    assert row.send_started_at == _NOW and row.attempts == 1
    assert row.next_attempt_at == _NOW + IN_DOUBT_RETRY_DELAY

    retry_at = row.next_attempt_at
    fake_discord.now = retry_at
    assert (await process_due_notifications(now=retry_at)).sent == 1
    assert len(fake_discord.posts(CHANNEL)) == 2 and len(fake_discord.messages(CHANNEL)) == 1
    await db.refresh(row)
    assert row.delivered_message_ids == fake_discord.messages(CHANNEL)


async def test_a_clear_error_on_the_retry_keeps_the_earlier_doubt(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    """Timeout (message made), then a refused connection: the first request may still be in the channel."""
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    route = ("POST", f"/channels/{CHANNEL}/messages")
    fake_discord.errors[route] = [
        (httpx.ReadTimeout("response lost"), True),
        (httpx.ConnectError("refused"), False),
    ]

    moment = _NOW
    for _ in range(2):
        fake_discord.now = moment
        assert (await process_due_notifications(now=moment)).failed == 1
        await db.refresh(row)
        assert row.send_started_at == _NOW
        assert row.next_attempt_at == moment + IN_DOUBT_RETRY_DELAY
        moment = row.next_attempt_at

    late = _NOW + NONCE_DEDUPE_WINDOW + timedelta(seconds=1)
    fake_discord.now = late
    assert (await process_due_notifications(now=late)).delivery_unknown == 1
    assert len(fake_discord.posts(CHANNEL)) == 2 and len(fake_discord.messages(CHANNEL)) == 1


async def test_refused_connection_leaves_the_row_retryable_with_backoff(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    route = ("POST", f"/channels/{CHANNEL}/messages")
    fake_discord.errors[route] = [(httpx.ConnectError("refused"), False)]

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.sent_at is None and row.send_started_at is None  # nothing can be in the channel
    assert row.claimed_at is None and row.last_error == "transport ConnectError"
    assert row.next_attempt_at == _NOW + wow_raid_notification_delivery_repo.backoff_delay(1)

    # Well past the nonce window, the retry still sends: nothing was delivered.
    retry_at = _NOW + timedelta(minutes=30)
    assert (await process_due_notifications(now=retry_at)).sent == 1
    await db.refresh(row)
    assert row.delivered_message_ids == fake_discord.messages(CHANNEL) and len(row.delivered_message_ids) == 1


async def test_a_retry_sends_only_the_chunks_not_yet_delivered(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(minutes=55))
    await _signup(db, event, "31")
    row = await _row(db, event, "ready_check", _NOW - timedelta(minutes=1))

    def two_chunks(**_kwargs: Any) -> list[dict[str, Any]]:
        return [{"content": "part one"}, {"content": "part two"}]

    monkeypatch.setattr(raid_notifications, "build_ready_check", two_chunks)
    route = ("POST", f"/channels/{CHANNEL}/messages")
    fake_discord.queued[route] = [(200, {"id": "c0"}), (503, {"message": "upstream"})]

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.delivered_message_ids == ["c0"] and row.send_started_at is None and row.sent_at is None

    assert (await process_due_notifications(now=row.next_attempt_at)).sent == 1
    contents = [c.body["content"] for c in fake_discord.posts(CHANNEL) if c.body is not None]
    assert contents == ["part one", "part two", "part two"]  # chunk one went once
    await db.refresh(row)
    assert row.sent_at is not None and row.delivered_message_ids == ["c0", *fake_discord.messages(CHANNEL)]


def test_the_retry_fits_inside_the_nonce_window() -> None:
    """Worst case from the first attempt T (see app.core.raid_delivery_constants).

    Crash after the send: free at T+30 s, a tick takes it by T+90 s.  Timeout:
    the call fails at T+8 s, due at T+38 s, taken by T+98 s.  With the sweep
    allowance that is T+113 s at worst: a 7 s margin inside the 2-minute window.
    """
    c = raid_delivery_constants
    tick = timedelta(seconds=scheduler_constants.RAID_NOTIFICATIONS_INTERVAL_SECONDS)
    call = timedelta(seconds=rest.REST_TIMEOUT_S)
    assert c.SEND_LEASE > call  # a live send is never taken over mid-call
    after_crash = c.SEND_LEASE + tick + c.SWEEP_ALLOWANCE
    after_timeout = call + c.IN_DOUBT_RETRY_DELAY + tick + c.SWEEP_ALLOWANCE
    assert max(after_crash, after_timeout) == timedelta(seconds=113)
    assert c.NONCE_DEDUPE_WINDOW - max(after_crash, after_timeout) == timedelta(seconds=7)


def test_nonce_is_stable_per_chunk_and_fits_discord() -> None:
    row_id = uuid.uuid4()
    nonce = raid_notification_delivery.nonce
    assert nonce(row_id, 0) == nonce(row_id, 0)
    assert nonce(row_id, 0) != nonce(row_id, 1)
    assert nonce(row_id, 0) != nonce(uuid.uuid4(), 0)
    assert all(len(nonce(row_id, i)) <= raid_notification_delivery.NONCE_LEN for i in (0, 1, 99))
    with pytest.raises(ValueError):
        nonce(row_id, raid_notification_delivery.MAX_CHUNKS)


@pytest.mark.parametrize("status", [502, 504])
async def test_a_gateway_error_is_in_doubt(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, status: int
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    fake_discord.queued[("POST", f"/channels/{CHANNEL}/messages")] = [(status, {"message": "bad gateway"})]

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.send_started_at == _NOW and row.next_attempt_at == _NOW + IN_DOUBT_RETRY_DELAY
    assert row.last_error == f"discord status={status} code=None"


async def test_the_bounded_timeout_is_in_doubt(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    monkeypatch.setattr(rest, "REST_TIMEOUT_S", 0.01)
    fake_discord.delay_s = 0.5  # Discord never answers within rest.bounded's timeout

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.last_error == "discord timeout"
    assert row.send_started_at == _NOW and row.next_attempt_at == _NOW + IN_DOUBT_RETRY_DELAY


async def test_a_long_rate_limit_is_not_in_doubt_and_waits_the_retry_after(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    retry_after = 3000.0  # longer than the client's wait budget and any backoff
    fake_discord.queued[("POST", f"/channels/{CHANNEL}/messages")] = [(429, {"retry_after": retry_after, "global": False})]

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.last_error == "discord status=429 code=None"
    assert row.send_started_at is None  # nothing was sent: not in doubt
    assert row.next_attempt_at == _NOW + timedelta(seconds=retry_after)
    assert len(fake_discord.posts(CHANNEL)) == 1  # the client didn't sleep and retry


async def test_a_short_retry_after_never_shortens_the_backoff(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    await wow_raid_notification_delivery_repo.mark_failed(
        db, row, error="429", now=_NOW, retry_after=timedelta(seconds=1)
    )
    assert row.next_attempt_at == _NOW + wow_raid_notification_delivery_repo.backoff_delay(1)


async def test_giving_up_after_rate_limits_is_not_delivery_unknown(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    row.attempts = MAX_ATTEMPTS - 1
    await db.flush()
    fake_discord.queued[("POST", f"/channels/{CHANNEL}/messages")] = [(429, {"retry_after": 3000.0, "global": False})]

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.sent_at is not None and row.send_started_at is None
    assert not (row.last_error or "").startswith("delivery_unknown")


async def test_a_dm_in_doubt_is_retried_with_the_same_nonce(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    round_due = _NOW - timedelta(minutes=1)
    event = await _raid(db, starts_at=_starts_for_round(round_due))
    await _signup(db, event, "55")
    dm = await _row(db, event, "consumables_reminder", round_due, target="55")
    route = ("POST", "/channels/dm-55/messages")
    fake_discord.errors[route] = [(httpx.ReadTimeout("response lost"), True)]

    fake_discord.now = _NOW
    await process_due_notifications(now=_NOW)
    await db.refresh(dm)
    assert dm.send_started_at == _NOW and dm.sent_at is None

    retry_at = _NOW + IN_DOUBT_RETRY_DELAY
    fake_discord.now = retry_at
    await process_due_notifications(now=retry_at)
    first, second = fake_discord.posts("dm-55")
    assert first.body is not None and second.body is not None and first.body["nonce"] == second.body["nonce"]
    assert len(fake_discord.messages("dm-55")) == 1
    await db.refresh(dm)
    assert dm.sent_at is not None and dm.delivered_message_ids == fake_discord.messages("dm-55")


async def test_giving_up_while_in_doubt_closes_as_delivery_unknown(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    row.attempts = MAX_ATTEMPTS - 1  # earlier refusals used up the other attempts
    await db.flush()
    fake_discord.errors[("POST", f"/channels/{CHANNEL}/messages")] = [(httpx.ReadTimeout("lost"), True)]

    assert (await process_due_notifications(now=_NOW)).failed == 1
    await db.refresh(row)
    assert row.sent_at is not None and row.send_started_at is None
    assert row.last_error == f"delivery_unknown: gave up after {MAX_ATTEMPTS} attempts, last transport ReadTimeout"


async def test_an_outage_that_closes_many_rows_raises_one_error_not_one_per_row(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, caplog: pytest.LogCaptureFixture
) -> None:
    db = bound_unit_of_work
    events = [await _raid(db, starts_at=_NOW + timedelta(hours=40 + hours)) for hours in (0, 1)]
    rows = [await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1)) for event in events]
    for row in rows:
        row.attempts = MAX_ATTEMPTS - 1
    await db.flush()
    fake_discord.always[("POST", f"/channels/{CHANNEL}/messages")] = (503, {"message": "upstream"})

    with caplog.at_level(logging.WARNING, logger=raid_notification_worker.logger.name):
        stats = await process_due_notifications(now=_NOW)

    assert stats.given_up == len(rows)
    errors = [record for record in caplog.records if record.levelno >= logging.ERROR]
    giving_up = [record for record in caplog.records if "giving up" in record.getMessage()]
    assert len(giving_up) == len(rows) and all(record.levelno == logging.WARNING for record in giving_up)
    assert [record.getMessage() for record in errors] == [
        f"raid_notifications: {len(rows)} notification(s) given up, 0 closed as delivery unknown this run"
    ]


async def test_a_chunk_another_worker_recorded_keeps_its_next_send_marker(
    bound_unit_of_work: AsyncSession,
) -> None:
    """A's late record of chunk 0 must not erase B's marker for chunk 1."""
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(minutes=55))
    row = await _row(db, event, "ready_check", _NOW - timedelta(minutes=1))
    row.delivered_message_ids = ["c0"]
    await db.flush()
    await wow_raid_notification_delivery_repo.start_send(db, row, now=_NOW)  # B sends chunk 1

    await wow_raid_notification_delivery_repo.record_delivered(db, row, index=0, message_id="c0")  # A, late
    await db.refresh(row)
    assert row.delivered_message_ids == ["c0"] and row.send_started_at == _NOW


# ---------------------------------------------------------------------------
# Event state
# ---------------------------------------------------------------------------


async def test_cancelled_event_and_cancel_kind_are_skipped(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    cancelled = await _raid(db, starts_at=_NOW + timedelta(hours=10), status="cancelled")
    nudge = await _row(db, cancelled, "signup_nudge", _NOW - timedelta(minutes=1))
    live = await _raid(db, starts_at=_NOW + timedelta(hours=10), guild_discord_id="5151")
    cancel_row = await _row(db, live, "raid_cancelled", _NOW - timedelta(minutes=1))

    stats = await process_due_notifications(now=_NOW)
    assert stats.skipped == 2
    assert fake_discord.calls == []
    await db.refresh(nudge)
    await db.refresh(cancel_row)
    assert nudge.sent_at is not None and nudge.last_error == "skipped: event cancelled"
    assert cancel_row.sent_at is not None and cancel_row.last_error is not None


async def test_closed_sign_ups_drop_the_nudge_but_the_ready_check_still_goes_out(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(minutes=55))
    await _signup(db, event, "31")
    event.closed_at = _NOW - timedelta(hours=1)
    nudge = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    await _row(db, event, "ready_check", _NOW - timedelta(minutes=1))

    stats = await process_due_notifications(now=_NOW)
    assert stats.skipped == 1 and stats.sent == 1
    await db.refresh(nudge)
    assert nudge.sent_at is not None and nudge.last_error == "skipped: sign-ups closed"
    [post] = fake_discord.posts(CHANNEL)
    assert post.body is not None
    assert post.body["content"].startswith("**Ready check — Onyxia's Lair starts <t:")
    assert post.body["allowed_mentions"] == {"parse": [], "users": ["31"]}


async def test_finished_raids_are_completed_and_missed_windows_dropped(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    finished = await _raid(db, starts_at=_NOW - timedelta(hours=7))
    upcoming = await _raid(db, starts_at=_NOW + timedelta(hours=20), guild_discord_id="5152")
    stale = await _row(db, upcoming, "signup_nudge", _NOW - timedelta(hours=28))

    stats = await process_due_notifications(now=_NOW)
    assert stats.completed_events == 1
    await db.refresh(finished)
    await db.refresh(upcoming)
    assert finished.status == "completed" and upcoming.status == "scheduled"
    await db.refresh(stale)
    assert stale.last_error == "skipped: missed its window"
    assert [c.method for c in fake_discord.calls] == ["PATCH", "PATCH"]  # the start sweep greys the post, completion shows it finished


async def test_noop_when_discord_disabled(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    monkeypatch.setattr(settings, "discord_enabled", False)

    stats = await process_due_notifications(now=_NOW)
    assert stats.claimed == 0 and fake_discord.calls == []
    await db.refresh(row)
    assert row.claimed_at is None and row.sent_at is None


# ---------------------------------------------------------------------------
# Two workers at once (real commits, separate connections)
# ---------------------------------------------------------------------------


async def test_concurrent_workers_never_double_send(db_engine: AsyncEngine, fake_discord: FakeDiscord) -> None:
    maker = async_sessionmaker(db_engine, expire_on_commit=False)

    @asynccontextmanager
    async def scope() -> AsyncIterator[AsyncSession]:
        async with maker() as session:
            async with session.begin():
                yield session

    guild_discord_id = f"conc-{uuid.uuid4().hex[:12]}"
    users = [str(600 + i) for i in range(12)]
    try:
        async with scope() as db:
            # The round opened a minute ago with no DM rows yet: both runs'
            # late passes race to schedule them, then both claim loops race.
            due = _NOW - timedelta(minutes=1)
            event = await _raid(db, starts_at=_starts_for_round(due), guild_discord_id=guild_discord_id)
            for user_id in users:
                await _signup(db, event, user_id)
            await _row(db, event, "ready_check", due)
            event_id = event.id

        fake_discord.delay_s = 0.01  # let the two runs interleave on the network await
        results = await asyncio.gather(
            process_due_notifications(now=_NOW, session_scope=scope),
            process_due_notifications(now=_NOW, session_scope=scope),
        )

        assert sum(r.late_dms for r in results) == len(users)
        assert sum(r.claimed for r in results) == len(users) + 1
        assert all(r.claimed > 0 for r in results)
        for user_id in users:
            assert len(fake_discord.posts(f"dm-{user_id}")) == 1, user_id
        assert len(fake_discord.posts(CHANNEL)) == 1
        async with scope() as db:
            rows = (
                await db.execute(select(WowRaidNotification).where(WowRaidNotification.event_id == event_id))
            ).scalars().all()
            assert all(row.sent_at is not None for row in rows)
    finally:
        async with scope() as db:
            await db.execute(delete(WowRaidGuild).where(WowRaidGuild.discord_guild_id == guild_discord_id))


async def test_a_send_taken_over_after_its_lease_posts_one_message(
    db_engine: AsyncEngine, fake_discord: FakeDiscord
) -> None:
    """Worker A stalls mid-send; B takes the row after the lease; one message, recorded once."""
    maker = async_sessionmaker(db_engine, expire_on_commit=False)

    @asynccontextmanager
    async def scope() -> AsyncIterator[AsyncSession]:
        async with maker() as session:
            async with session.begin():
                yield session

    guild_discord_id = f"lease-{uuid.uuid4().hex[:12]}"
    try:
        async with scope() as db:
            event = await _raid(db, starts_at=_NOW + timedelta(hours=40), guild_discord_id=guild_discord_id)
            row_id = (await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))).id

        fake_discord.hold_first_post = True
        worker_a = asyncio.create_task(process_due_notifications(now=_NOW, session_scope=scope))
        await asyncio.wait_for(fake_discord.arrived.wait(), timeout=5)

        later = _NOW + timedelta(seconds=45)
        stats_b = await process_due_notifications(now=later, session_scope=scope)
        assert stats_b.claimed == 1 and stats_b.sent == 1
        fake_discord.release.set()
        stats_a = await asyncio.wait_for(worker_a, timeout=5)
        assert stats_a.claimed == 1

        first, second = fake_discord.posts(CHANNEL)
        assert first.body is not None and second.body is not None
        assert first.body["nonce"] == second.body["nonce"]
        [made] = fake_discord.messages(CHANNEL)
        async with scope() as db:
            row = await db.get(WowRaidNotification, row_id)
            assert row is not None
            assert row.sent_at is not None and row.send_started_at is None
            assert row.delivered_message_ids == [made]
    finally:
        async with scope() as db:
            await db.execute(delete(WowRaidGuild).where(WowRaidGuild.discord_guild_id == guild_discord_id))


# ---------------------------------------------------------------------------
# Rate limits that provably sent nothing
# ---------------------------------------------------------------------------


async def test_a_rate_limit_after_an_in_doubt_attempt_keeps_the_doubt_and_never_re_sends_past_the_window(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    row = await _row(db, event, "signup_nudge", _NOW - timedelta(minutes=1))
    route = ("POST", f"/channels/{CHANNEL}/messages")
    fake_discord.errors[route] = [(httpx.ReadTimeout("response lost"), True)]  # made, then lost

    fake_discord.now = _NOW
    await process_due_notifications(now=_NOW)
    retry_at = _NOW + IN_DOUBT_RETRY_DELAY
    retry_after = timedelta(seconds=3000)
    fake_discord.queued[route] = [(429, {"retry_after": retry_after.total_seconds(), "global": False})]
    fake_discord.now = retry_at
    await process_due_notifications(now=retry_at)

    await db.refresh(row)
    assert row.send_started_at == _NOW  # the earlier doubt survives the clear refusal
    assert row.next_attempt_at == retry_at + retry_after
    assert row.sent_at is None

    calls_before = len(fake_discord.calls)
    past_window = row.next_attempt_at
    assert past_window - _NOW > NONCE_DEDUPE_WINDOW
    fake_discord.now = past_window
    await process_due_notifications(now=past_window)

    await db.refresh(row)
    assert len(fake_discord.calls) == calls_before  # not re-sent
    assert len(fake_discord.messages(CHANNEL)) == 1
    assert row.sent_at is not None
    assert (row.last_error or "").startswith("delivery_unknown")


async def test_a_dm_rate_limit_is_a_failure_not_undeliverable_and_not_in_doubt(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    round_due = _NOW - timedelta(minutes=1)
    event = await _raid(db, starts_at=_starts_for_round(round_due))
    await _signup(db, event, "55")
    dm = await _row(db, event, "consumables_reminder", round_due, target="55")
    fake_discord.queued[("POST", "/channels/dm-55/messages")] = [(429, {"retry_after": 3000.0, "global": False})]

    stats = await process_due_notifications(now=_NOW)

    assert (stats.failed, stats.undeliverable) == (1, 0)
    await db.refresh(dm)
    assert dm.last_error == "discord status=429 code=None"
    assert dm.send_started_at is None and dm.sent_at is None
    assert dm.next_attempt_at == _NOW + timedelta(seconds=3000)


@pytest.mark.parametrize(("is_global", "claimed"), [(True, 1), (False, 2)])
async def test_only_a_global_rate_limit_ends_the_run(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, is_global: bool, claimed: int
) -> None:
    db = bound_unit_of_work
    first_event = await _raid(db, starts_at=_NOW + timedelta(hours=40))
    second_event = await _raid(db, starts_at=_NOW + timedelta(hours=41))
    first = await _row(db, first_event, "signup_nudge", _NOW - timedelta(minutes=2))
    second = await _row(db, second_event, "signup_nudge", _NOW - timedelta(minutes=1))
    fake_discord.queued[("POST", f"/channels/{CHANNEL}/messages")] = [
        (429, {"retry_after": 3000.0, "global": is_global})
    ] * 2

    stats = await process_due_notifications(now=_NOW)

    assert (stats.claimed, stats.failed) == (claimed, claimed)
    await db.refresh(first)
    await db.refresh(second)
    assert first.attempts == 1
    assert second.attempts == claimed - 1  # a global limit leaves the next row unsent and unspent

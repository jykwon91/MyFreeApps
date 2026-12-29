"""A completed raid's post is stamped as shown-finished only after Discord took the edit, and retried until then.

Every timestamp is in 2001, so no real row in the shared local test database is ever due.
"""
from __future__ import annotations

import uuid
import logging
from datetime import timedelta

import pytest
from sqlalchemy import text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.wow.wow_raid_event import WowRaidEvent
from app.repositories.wow import wow_raid_event_repo, wow_raid_sweep_repo
from app.services.discord import raid_publisher
from app.services.wow import raid_sweeps
from app.services.wow.raid_deadline import FINISHED_HINT
from app.services.wow.raid_notification_worker import process_due_notifications

from discord_raid_harness import CHANNEL, FakeDiscord
from test_wow_raid_sweeps_db import _NOW, _POST, _raid


@pytest.fixture(autouse=True)
def _discord_on(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "discord_enabled", True)


async def _started_raid(db: AsyncSession, *, hours_ago: float = 7, message_id: str = _POST) -> WowRaidEvent:
    event = await _raid(db, starts_at=_NOW - timedelta(hours=hours_ago), message_id=message_id)
    await wow_raid_event_repo.set_start_applied(db, event, _NOW - timedelta(hours=hours_ago))
    return event


async def test_a_completion_the_render_never_followed_is_finished_on_the_next_run(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The process dying (or Discord refusing) between the completion's commit and the edit leaves it unstamped."""
    db = bound_unit_of_work
    event = await _started_raid(db)

    async def _never_landed(_event_id: uuid.UUID) -> bool:
        return False

    with monkeypatch.context() as crash:
        crash.setattr(raid_publisher, "refresh_public_message", _never_landed)
        stats = await process_due_notifications(now=_NOW)
    assert (stats.completed_events, stats.finished_rendered) == (1, 0)
    await db.refresh(event)
    assert event.status == "completed" and event.finished_rendered_at is None

    caught_up = await process_due_notifications(now=_NOW + timedelta(minutes=1))
    assert (caught_up.completed_events, caught_up.finished_rendered) == (0, 1)
    await db.refresh(event)
    assert event.finished_rendered_at is not None
    (edit,) = fake_discord.public_edits()
    assert edit.body is not None and edit.body["embeds"][0]["footer"]["text"].endswith(FINISHED_HINT)

    fake_discord.clear()
    again = await process_due_notifications(now=_NOW + timedelta(minutes=2))
    assert again.finished_rendered == 0 and fake_discord.public_edits() == []


async def test_an_edit_discord_refuses_leaves_the_raid_unstamped_and_the_others_stamped(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    refused = await _started_raid(db, hours_ago=8, message_id="9001")
    shown = await _started_raid(db, hours_ago=7, message_id="9002")
    fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/9001", 500, 0)

    stats = await process_due_notifications(now=_NOW)

    assert (stats.completed_events, stats.finished_rendered) == (2, 1)
    await db.refresh(refused)
    await db.refresh(shown)
    assert refused.finished_rendered_at is None and shown.finished_rendered_at is not None
    # The refused raid is tried once a run: the next one gets its edit through.
    fake_discord.clear()
    assert (await process_due_notifications(now=_NOW + timedelta(minutes=1))).finished_rendered == 1
    await db.refresh(refused)
    assert refused.finished_rendered_at is not None


async def test_a_raid_whose_completion_raises_does_not_block_the_raids_behind_it(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    poison = await _started_raid(db, hours_ago=8, message_id="9001")
    healthy = await _started_raid(db, hours_ago=7, message_id="9002")
    real_mark = wow_raid_event_repo.mark_completed

    async def _mark(session: AsyncSession, event: WowRaidEvent) -> WowRaidEvent:
        if event.id == poison.id:
            raise RuntimeError("poison row")
        return await real_mark(session, event)

    monkeypatch.setattr(wow_raid_event_repo, "mark_completed", _mark)

    stats = await process_due_notifications(now=_NOW)

    assert (stats.completed_events, stats.finished_rendered) == (1, 1)
    await db.refresh(poison)
    await db.refresh(healthy)
    assert poison.status == "scheduled" and healthy.status == "completed" and healthy.finished_rendered_at is not None


async def test_a_completed_raid_with_no_post_is_stamped_without_an_edit(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _started_raid(db)
    await wow_raid_event_repo.clear_message_id(db, event)
    await wow_raid_event_repo.mark_completed(db, event)

    stats = await process_due_notifications(now=_NOW)

    assert stats.finished_rendered == 1 and fake_discord.public_edits() == []


async def test_refresh_says_whether_the_edit_landed(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _started_raid(db)
    assert await raid_publisher.refresh_public_message(event.id) is True

    fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/{_POST}", 500, 0)
    assert await raid_publisher.refresh_public_message(event.id) is False  # Discord's own error: may work later

    fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/{_POST}", 403, 50013)
    assert await raid_publisher.refresh_public_message(event.id) is True  # refused for good: nothing left to show

    assert await raid_publisher.refresh_public_message(uuid.uuid4()) is True  # no such raid: nothing to show


async def test_the_migration_left_the_column_and_the_partial_index(db: AsyncSession) -> None:
    index = (
        await db.execute(text("SELECT indexdef FROM pg_indexes WHERE indexname = 'ix_wowraidevent_finished_render_due'"))
    ).scalar_one()
    assert "WHERE" in index and "finished_rendered_at IS NULL" in index and "'completed'" in index


async def test_a_raid_another_worker_already_stamped_is_not_claimed_again(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work
    event = await _started_raid(db)
    await wow_raid_event_repo.mark_completed(db, event)
    assert await wow_raid_sweep_repo.claim_finished_render(db, event.id) is True

    await wow_raid_sweep_repo.set_finished_rendered(db, event.id, _NOW)

    assert await wow_raid_sweep_repo.claim_finished_render(db, event.id) is False


@pytest.mark.parametrize(("status", "code"), [(403, 50013), (403, 50001), (404, 10003), (404, 10004)])
async def test_a_refusal_retrying_cannot_change_is_stamped_and_logged_once(
    status: int, code: int, bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, caplog: pytest.LogCaptureFixture
) -> None:
    db = bound_unit_of_work
    event = await _started_raid(db)
    fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/{_POST}", status, code)

    with caplog.at_level(logging.INFO):
        first = await process_due_notifications(now=_NOW)
        again = await process_due_notifications(now=_NOW + timedelta(minutes=1))

    assert (first.finished_rendered, again.finished_rendered) == (1, 0)
    await db.refresh(event)
    assert event.finished_rendered_at is not None
    patches = [call for call in fake_discord.calls if call.method == "PATCH"]
    assert len(patches) == 1
    refusals = [r for r in caplog.records if "refused the edit" in r.getMessage()]
    assert len(refusals) == 1 and refusals[0].levelno == logging.WARNING


async def test_a_retried_edit_is_logged_below_warning(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, caplog: pytest.LogCaptureFixture
) -> None:
    await _started_raid(bound_unit_of_work)
    fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/{_POST}", 500, 0)

    with caplog.at_level(logging.INFO):
        await process_due_notifications(now=_NOW)

    # (The shared Discord client logs its own line for every failed call; the sweep and the publisher stay quiet.)
    assert [r for r in caplog.records if r.levelno >= logging.WARNING and r.name.startswith("app.")] == []


async def test_a_raid_completed_late_still_gets_its_post_edited(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    """A worker outage, or a fixed poison row, completes a raid days after it started."""
    db = bound_unit_of_work
    event = await _started_raid(db, hours_ago=80)

    stats = await process_due_notifications(now=_NOW)

    assert (stats.completed_events, stats.finished_rendered) == (1, 1)
    await db.refresh(event)
    assert event.finished_rendered_at is not None and len(fake_discord.public_edits()) == 1


async def test_the_retry_window_counts_from_completion_not_from_the_start(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _started_raid(db, hours_ago=8)
    await wow_raid_event_repo.mark_completed(db, event)
    await db.flush()
    await db.execute(
        update(WowRaidEvent).where(WowRaidEvent.id == event.id).values(
            updated_at=_NOW - raid_sweeps.FINISHED_RENDER_WINDOW - timedelta(hours=1)
        )
    )

    assert (await process_due_notifications(now=_NOW)).finished_rendered == 0
    assert fake_discord.public_edits() == []

    await db.execute(
        update(WowRaidEvent).where(WowRaidEvent.id == event.id).values(
            updated_at=_NOW - raid_sweeps.FINISHED_RENDER_WINDOW + timedelta(hours=1)
        )
    )
    assert (await process_due_notifications(now=_NOW)).finished_rendered == 1


async def test_a_discord_outage_ends_the_step_when_its_time_is_used_and_the_database_steps_still_run(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    raids = 5
    for i in range(raids):
        await _started_raid(db, hours_ago=8 + i, message_id=f"90{i:02d}")
    clock = [0.0]
    attempts: list[uuid.UUID] = []

    async def _each_attempt_waits_out_the_timeout(event_id: uuid.UUID, **_kwargs: object) -> bool:
        attempts.append(event_id)
        clock[0] += raid_sweeps.FINISHED_RENDER_BUDGET / 2
        return False

    monkeypatch.setattr(raid_sweeps, "_monotonic", lambda: clock[0])
    monkeypatch.setattr(raid_sweeps.raid_publisher, "refresh_public_message", _each_attempt_waits_out_the_timeout)

    stats = await process_due_notifications(now=_NOW)

    assert len(attempts) == 2
    assert (stats.completed_events, stats.finished_rendered, stats.attendance_recorded) == (raids, 0, raids)


async def test_raids_that_keep_failing_or_raising_do_not_starve_a_newer_healthy_one(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = bound_unit_of_work
    poison = [await _started_raid(db, hours_ago=20 + i, message_id=f"80{i:02d}") for i in range(4)]
    healthy = await _started_raid(db, hours_ago=8, message_id="8099")
    real = raid_publisher.refresh_public_message
    poison_ids = {event.id for event in poison}

    async def _poison_raises(event_id: uuid.UUID, **kwargs: object) -> bool:
        if event_id in poison_ids:
            raise RuntimeError("a render bug on this raid")
        return await real(event_id, **kwargs)  # type: ignore[arg-type]

    monkeypatch.setattr(raid_sweeps.raid_publisher, "refresh_public_message", _poison_raises)

    first = await process_due_notifications(now=_NOW)

    await db.refresh(healthy)
    assert healthy.finished_rendered_at is not None and first.finished_rendered == 1


async def test_raids_whose_edit_keeps_failing_do_not_starve_a_newer_healthy_one(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    for i in range(4):
        await _started_raid(db, hours_ago=20 + i, message_id=f"80{i:02d}")
        fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/80{i:02d}", 500, 0)
    healthy = await _started_raid(db, hours_ago=8, message_id="8099")

    first = await process_due_notifications(now=_NOW)

    await db.refresh(healthy)
    assert healthy.finished_rendered_at is not None and first.finished_rendered == 1


async def test_a_reset_bot_token_is_retried_not_stamped(
    bound_unit_of_work: AsyncSession, fake_discord: FakeDiscord
) -> None:
    db = bound_unit_of_work
    event = await _started_raid(db)
    fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/{_POST}", 401, 0)

    assert await raid_publisher.refresh_public_message(event.id) is False

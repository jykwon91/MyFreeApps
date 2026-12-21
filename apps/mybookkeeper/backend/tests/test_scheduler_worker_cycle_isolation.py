"""Every part of a scheduler tick contains its own failure.

One org's Gmail (in its own task, see test_scheduler_worker_gmail_task), the channel-iCal poll, the utility-plan check, the bank sync, the net worth snapshot, lease
hand-over and the rent reminders each log what went wrong and never skip the
parts after them — a single bad mailbox or DB blip must not cost every other
org its sync or a tenant their reminder.
"""
from __future__ import annotations

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.models.integrations.gmail_sync_target import GmailSyncTarget
from app.workers import scheduler_worker

_WORKER = "app.workers.scheduler_worker"


def _target() -> GmailSyncTarget:
    return MagicMock(spec=GmailSyncTarget, organization_id=uuid.uuid4(), user_id=uuid.uuid4())


@contextmanager
def _cycle(
    *,
    targets: AsyncMock | None = None,
    gmail: AsyncMock | None = None,
    channels: AsyncMock | None = None,
    leases: AsyncMock | None = None,
    plans: AsyncMock | None = None,
    plaid: AsyncMock | None = None,
    net_worth: AsyncMock | None = None,
    receipts: AsyncMock | None = None,
) -> Iterator[dict[str, AsyncMock]]:
    mocks = {
        "targets": targets or AsyncMock(return_value=[]),
        "gmail": gmail or AsyncMock(),
        "channels": channels or AsyncMock(return_value=0),
        "leases": leases or AsyncMock(return_value=0),
        "plans": plans or AsyncMock(return_value=[]),
        "plaid": plaid or AsyncMock(return_value=0),
        "net_worth": net_worth or AsyncMock(return_value=0),
        "receipts": receipts or AsyncMock(return_value=0),
    }
    with (
        patch(f"{_WORKER}.get_gmail_sync_targets", mocks["targets"]),
        patch(f"{_WORKER}.sync_gmail_connection", mocks["gmail"]),
        patch(f"{_WORKER}.poll_all_channels", mocks["channels"]),
        patch(f"{_WORKER}.lease_handover_service.end_replaced_leases", mocks["leases"]),
        patch(f"{_WORKER}.utility_plan_service.sweep_plans_needing_renewal", mocks["plans"]),
        patch(f"{_WORKER}.plaid_sync_service.sync_all_active", mocks["plaid"]),
        patch(f"{_WORKER}.net_worth_service.record_all_today", mocks["net_worth"]),
        patch(f"{_WORKER}.receipt_auto_send_service.send_waiting_receipts", mocks["receipts"]),
    ):
        yield mocks


def _assert_later_steps_ran(mocks: dict[str, AsyncMock]) -> None:
    mocks["channels"].assert_awaited_once()
    mocks["plans"].assert_awaited_once()
    mocks["plaid"].assert_awaited_once()
    mocks["net_worth"].assert_awaited_once()


async def test_one_orgs_gmail_failure_does_not_skip_other_orgs_or_steps(
    caplog: pytest.LogCaptureFixture,
) -> None:
    first, second = _target(), _target()
    gmail = AsyncMock(side_effect=[RuntimeError("mailbox broke"), None])
    with _cycle(targets=AsyncMock(return_value=[first, second]), gmail=gmail):
        await scheduler_worker.sync_all_gmail()
    assert [c.args[0] for c in gmail.await_args_list] == [first, second]
    assert f"Gmail sync failed for org {first.organization_id}" in caplog.text


async def test_listing_gmail_targets_failing_is_logged_not_raised(caplog: pytest.LogCaptureFixture) -> None:
    with _cycle(targets=AsyncMock(side_effect=ConnectionError("db down"))) as mocks:
        await scheduler_worker.sync_all_gmail()
    mocks["gmail"].assert_not_awaited()
    assert "Listing Gmail sync targets failed" in caplog.text


async def test_the_in_tick_cycle_leaves_gmail_to_its_own_task() -> None:
    with _cycle() as mocks:
        await scheduler_worker.run_sync_cycle()
    mocks["targets"].assert_not_awaited()
    _assert_later_steps_ran(mocks)


async def test_channel_ical_failure_still_runs_the_plan_check() -> None:
    with _cycle(channels=AsyncMock(side_effect=RuntimeError("feed down"))) as mocks:
        await scheduler_worker.run_sync_cycle()
    _assert_later_steps_ran(mocks)


async def test_a_failed_receipt_sweep_is_logged_and_the_cost_sync_still_runs(
    caplog: pytest.LogCaptureFixture,
) -> None:
    cost_sync = AsyncMock(return_value=True)
    with (
        _cycle(receipts=AsyncMock(side_effect=RuntimeError("db blip"))) as mocks,
        patch(f"{_WORKER}.rent_reminder_dispatch_service.run_tick", AsyncMock()),
        patch(f"{_WORKER}.run_cost_sync_once", cost_sync),
    ):
        ran = await scheduler_worker.run_tick(full_cycle=False, transparency_sync=True)
    mocks["receipts"].assert_awaited_once()
    cost_sync.assert_awaited_once()
    assert ran is True
    assert "Automatic receipt sweep failed" in caplog.text


async def test_lease_hand_over_runs_every_tick_and_a_failure_still_sends_reminders() -> None:
    reminders = AsyncMock()
    with (
        _cycle(leases=AsyncMock(side_effect=RuntimeError("db blip"))) as mocks,
        patch(f"{_WORKER}.rent_reminder_dispatch_service.run_tick", reminders),
    ):
        await scheduler_worker.run_tick(full_cycle=False, transparency_sync=False)
    mocks["leases"].assert_awaited_once()
    mocks["targets"].assert_not_awaited()
    reminders.assert_awaited_once()


async def test_utility_plan_failure_is_contained() -> None:
    with _cycle(plans=AsyncMock(side_effect=RuntimeError("db blip"))) as mocks:
        await scheduler_worker.run_sync_cycle()
    _assert_later_steps_ran(mocks)


async def test_bank_sync_failure_is_logged_not_raised(caplog: pytest.LogCaptureFixture) -> None:
    with _cycle(plaid=AsyncMock(side_effect=RuntimeError("db blip"))) as mocks:
        await scheduler_worker.run_sync_cycle()
    mocks["plaid"].assert_awaited_once()
    mocks["net_worth"].assert_awaited_once()
    assert "Daily Plaid sync failed" in caplog.text


async def test_net_worth_snapshot_failure_is_logged_not_raised(caplog: pytest.LogCaptureFixture) -> None:
    with _cycle(net_worth=AsyncMock(side_effect=RuntimeError("db blip"))) as mocks:
        await scheduler_worker.run_sync_cycle()
    mocks["net_worth"].assert_awaited_once()
    assert "Daily net worth snapshot failed" in caplog.text


async def test_reminders_still_run_after_every_cycle_step_failed() -> None:
    reminders = AsyncMock()
    failing = AsyncMock(side_effect=RuntimeError("down"))
    with (
        _cycle(
            targets=failing, channels=failing, leases=failing, plans=failing, plaid=failing,
            net_worth=failing,
        ),
        patch(f"{_WORKER}.rent_reminder_dispatch_service.run_tick", reminders),
    ):
        await scheduler_worker.run_tick(full_cycle=True, transparency_sync=False)
    reminders.assert_awaited_once()


async def test_a_reminder_failure_is_logged_not_raised(caplog: pytest.LogCaptureFixture) -> None:
    with patch(
        f"{_WORKER}.rent_reminder_dispatch_service.run_tick",
        AsyncMock(side_effect=RuntimeError("sms down")),
    ):
        await scheduler_worker.send_due_rent_reminders()
    assert "Rent reminder tick failed" in caplog.text

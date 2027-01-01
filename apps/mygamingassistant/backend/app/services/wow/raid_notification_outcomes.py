"""What became of a claimed notification — the raid notification worker's outcomes.

``raid_notification_worker`` turns each claimed row into one of these and
records it on the row (sent, skipped, retried with backoff, given up,
closed with its delivery unknown, or re-checked later); ``RunStats`` tallies a run for its log line.
"""
from __future__ import annotations

from dataclasses import astuple, dataclass, fields
from datetime import datetime, timedelta


@dataclass(frozen=True)
class Sent:
    detail: str = ""
    # (chunk index, Discord message id) of the last message, stored with sent_at.
    delivered: tuple[int, str] | None = None


@dataclass(frozen=True)
class Skipped:
    reason: str


@dataclass(frozen=True)
class Failed:
    error: str
    # Discord may have made the message anyway (a timeout, a crash mid-send).
    in_doubt: bool = False
    # Discord's own ``retry_after`` for a 429 the shared client wouldn't sleep out.
    retry_after: timedelta | None = None
    # A global limit: every send is refused until it lifts, so the run stops.
    global_limit: bool = False


@dataclass(frozen=True)
class Undeliverable:
    error: str


@dataclass(frozen=True)
class DeliveryUnknown:
    error: str


@dataclass(frozen=True)
class Deferred:
    until: datetime


Outcome = Sent | Skipped | Failed | Undeliverable | DeliveryUnknown | Deferred


@dataclass
class RunStats:
    claimed: int = 0
    sent: int = 0
    skipped: int = 0
    failed: int = 0
    undeliverable: int = 0
    delivery_unknown: int = 0
    given_up: int = 0
    deferred: int = 0
    completed_events: int = 0
    finished_rendered: int = 0
    repeats_posted: int = 0
    repeats_stopped: int = 0
    attendance_recorded: int = 0
    minimum_cancelled: int = 0
    posts_deleted: int = 0
    late_dms: int = 0
    deadline_closed: int = 0
    started: int = 0

    @property
    def busy(self) -> bool:
        """Whether the run did anything — only then is its run-done line logged."""
        return any(astuple(self))

    def summary(self) -> str:
        """``claimed=1 sent=1 …`` — every counter, for the run-done line."""
        return " ".join(f"{f.name}={getattr(self, f.name)}" for f in fields(self))

    def count(self, outcome: Outcome) -> None:
        if isinstance(outcome, Sent):
            self.sent += 1
        elif isinstance(outcome, Skipped):
            self.skipped += 1
        elif isinstance(outcome, Failed):
            self.failed += 1
        elif isinstance(outcome, Undeliverable):
            self.undeliverable += 1
        elif isinstance(outcome, DeliveryUnknown):
            self.delivery_unknown += 1
        else:
            self.deferred += 1

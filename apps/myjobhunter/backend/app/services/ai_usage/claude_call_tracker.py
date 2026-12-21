"""Counts the Claude calls one request makes, so a charge is never refunded after Claude ran.

``claude_service`` notes every call just before it is sent. ``ai_quota_service.reserve`` starts the
tracker for the request (a ``ContextVar`` holding one mutable counter, so a call made from a task
the request spawned still counts) and records the count on the charge; ``refund`` refuses a charge
once the count has moved. Workers and background jobs never reserve through a request, so for them
noting a call does nothing.
"""
from __future__ import annotations

from contextvars import ContextVar
from dataclasses import dataclass


@dataclass
class _Tracker:
    calls: int = 0


_current: ContextVar[_Tracker | None] = ContextVar("claude_call_tracker", default=None)


def start_tracking() -> int:
    """Begin counting for this request (once) and return the calls made so far."""
    tracker = _current.get()
    if tracker is None:
        tracker = _Tracker()
        _current.set(tracker)
    return tracker.calls


def note_claude_call() -> None:
    tracker = _current.get()
    if tracker is not None:
        tracker.calls += 1


def calls_since(count: int) -> int:
    tracker = _current.get()
    return 0 if tracker is None else tracker.calls - count

"""Records the Claude calls one request makes, so a charge is never refunded after its call ran.

``ClaudeCallTrackingMiddleware`` installs one tracker per HTTP request, and ``claude_service`` notes
every call (by context type) just before it is sent. Every task the request spawns copies the context
and so shares the same tracker object. ``reserve`` keeps a reference to the tracker and the number of
calls made so far on the charge; ``refund`` refuses a charge when a call that belongs to its kind was
made since, and also when there is no tracker at all (a charge taken outside a request is never
refunded). Workers and background jobs have no tracker and never refund.
"""
from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field


@dataclass(eq=False)
class ClaudeCallTracker:
    context_types: list[str] = field(default_factory=list)
    # Calls that turned out not to have spent anything (a search Tavily refused before running it).
    released: set[int] = field(default_factory=set)

    def calls_so_far(self) -> int:
        return len(self.context_types)

    def types_since(self, count: int) -> list[str]:
        return [t for i, t in enumerate(self.context_types) if i >= count and i not in self.released]


_current: ContextVar[ClaudeCallTracker | None] = ContextVar("claude_call_tracker", default=None)


def current() -> ClaudeCallTracker | None:
    return _current.get()


@contextmanager
def track_request() -> Iterator[ClaudeCallTracker]:
    """Install a fresh tracker for the code run inside (one HTTP request)."""
    tracker = ClaudeCallTracker()
    token = _current.set(tracker)
    try:
        yield tracker
    finally:
        _current.reset(token)


def note_claude_call(context_type: str) -> int | None:
    """Record a call about to be sent; returns its number for ``release_claude_call``, or None with no tracker."""
    tracker = _current.get()
    if tracker is None:
        return None
    tracker.context_types.append(context_type)
    return len(tracker.context_types) - 1


def release_claude_call(call: int | None) -> None:
    """Take a noted call back: it ended without spending anything, so a charge is refundable again."""
    tracker = _current.get()
    if tracker is not None and call is not None:
        tracker.released.add(call)

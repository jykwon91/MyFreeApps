"""Run async work only once the unit of work that asked for it has committed.

``run_after_commit(db, action)`` remembers ``action`` on the session. When that
session's transaction commits, each remembered action is started as its own task,
so the work never runs inside the transaction and its failure can't roll it back
or delay it. A rollback forgets the actions. A savepoint released or rolled back is neither:
only the outermost transaction ending counts. Importing this module is what hooks
the session class, so every process that registers an action has the hook.

An action runs on the event loop that committed, with the committing request's
context (the audit actor included). It is not awaited: a process that exits first
loses it, so anything that must happen needs a sweep as its backstop.
"""
from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

PostCommitAction = Callable[[], Awaitable[None]]

_ACTIONS_KEY = "post_commit_actions"
# The loop holds tasks weakly; without this a running action could be collected.
_running: set[asyncio.Task[None]] = set()


def run_after_commit(db: AsyncSession, action: PostCommitAction) -> None:
    db.sync_session.info.setdefault(_ACTIONS_KEY, []).append(action)


def _start(action: PostCommitAction) -> None:
    try:
        task = asyncio.get_running_loop().create_task(action())
    except RuntimeError:
        logger.warning("No running event loop to start a post-commit action on; it is skipped")
        return
    _running.add(task)
    task.add_done_callback(_finished)


def _finished(task: asyncio.Task[None]) -> None:
    _running.discard(task)
    if task.cancelled():
        return
    exc = task.exception()
    if exc is not None:
        logger.warning("A post-commit action failed", exc_info=exc)


async def wait_for_actions() -> None:
    """Wait for the actions already started (tests use it to see their outcome)."""
    await asyncio.gather(*_running, return_exceptions=True)


def _on_commit(session: Session) -> None:
    # A savepoint releasing is not the unit of work committing: the outer transaction is still open.
    if session.in_nested_transaction():
        return
    for action in session.info.pop(_ACTIONS_KEY, []):
        _start(action)


def _on_rollback(session: Session) -> None:
    # A savepoint rolling back leaves the outer transaction, and what it queued, standing.
    if session.in_nested_transaction():
        return
    session.info.pop(_ACTIONS_KEY, None)


event.listen(Session, "after_commit", _on_commit)
event.listen(Session, "after_rollback", _on_rollback)

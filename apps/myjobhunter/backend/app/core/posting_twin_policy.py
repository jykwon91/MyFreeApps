"""Which stored rows a fetched posting is a copy of, and what to do about it.

Pure decisions over stored rows (``TwinCandidate``); the repository loads, locks
and writes. Rows sharing a ``fingerprint`` are candidates only: a listing is a
copy of a stored posting when their descriptions match too
(``descriptions_match``), and the rows of one posting share its
``content_hash``. ``uq_discovered_user_content_hash`` lets one undismissed row,
the holder, carry each. Dismissed rows keep theirs.

The backfill migration (``postfp261222``) uses a frozen copy of
``is_kept``, ``is_listed``, ``suppresses``, ``is_turned_down`` and ``keeper_rank``
(``alembic/frozen/posting_dedup_v1.py``);
``tests/test_posting_twin_policy.py`` checks the two agree.
"""
from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime, timedelta

from app.core.description_similarity import pairs_match, word_pairs
from app.core.discovery_source_rank import COMPANY_BOARD_SOURCES, outranks
from app.core.posting_twin_constants import TURNED_DOWN_WINDOW_DAYS
from app.core.twin_action import TwinAction
from app.core.twin_candidate import TwinCandidate

_TURNED_DOWN_WINDOW = timedelta(days=TURNED_DOWN_WINDOW_DAYS)


def is_kept(row: TwinCandidate) -> bool:
    """The user saved it (now or before dismissing it) or applied to it."""
    return (
        row.saved_at is not None
        or row.saved_before_dismissed_at is not None
        or row.promoted_application_id is not None
    )


def is_listed(row: TwinCandidate, now: datetime) -> bool:
    """Not expired and not past its declared close date (``active_only_predicate``)."""
    return row.expired_at is None and (row.source_expires_at is None or row.source_expires_at >= now)


def suppresses(row: TwinCandidate, now: datetime) -> bool:
    """Dismissed or applied to, and decided or last written (``updated_at``) within the window.

    Outside it the decision no longer speaks for a new listing: a company that
    lists the title again months later is usually hiring again.

    ``updated_at`` stands in for "last listed", but every write of the row moves
    it, so the window is really 90 days after the row's last write:
    - a refetch under its own id, a confirm by a copy, a revive or a hand-over
      (``discovery_posting_repository``);
    - the expiry sweeps, which expire dismissed rows too
      (``mark_missing_as_expired``, ``mark_unseen_as_expired``);
    - an embedding write (``write_posting_embeddings``, re-embeds included);
    - triage: dismiss, dismiss again, undo dismiss, save, promote, link.
    A copy held back (``skip``) writes nothing, so it doesn't renew the window.
    """
    if not is_turned_down(row):
        return False
    decided_at = row.dismissed_at or row.promoted_at or row.updated_at
    return max(decided_at, row.updated_at) >= now - _TURNED_DOWN_WINDOW


def is_turned_down(row: TwinCandidate) -> bool:
    return row.dismissed_at is not None or row.promoted_application_id is not None


def keeper_rank(row: TwinCandidate, now: datetime) -> tuple[object, ...]:
    """Lowest first: the row a posting is kept under when several are stored."""
    return (
        row.promoted_application_id is None,
        row.saved_at is None,
        not is_listed(row, now),
        row.source not in COMPANY_BOARD_SOURCES,
        row.score is None,
        -row.discovered_at.timestamp(),
        str(row.id),
    )


def matching_row(
    description: str | None, candidates: Sequence[TwinCandidate], now: datetime,
) -> TwinCandidate | None:
    """The stored row whose posting (``content_hash``) ``description`` is a copy of, if any.

    Left out: candidates without a hash (retired copies), and ones turned down
    longer ago than the window (``suppresses``), so a new requisition listed
    months after a dismissal is a new posting. When copies of several stored
    postings match, the posting of the best-ranked one.
    """
    pairs = word_pairs(description)
    matches = [
        row for row in candidates
        if row.content_hash is not None
        and (suppresses(row, now) or not is_turned_down(row))
        and pairs_match(pairs, word_pairs(row.description))
    ]
    if not matches:
        return None
    return min(matches, key=lambda row: keeper_rank(row, now))


def decide(
    own: TwinCandidate | None,
    posting: Sequence[TwinCandidate],
    *,
    source: str,
    content_hash: str | None,
    now: datetime,
) -> TwinAction:
    """What to do with a listing from ``source`` whose posting is ``content_hash``.

    ``own``: the listing's own row, if stored. ``posting``: the other rows of
    the posting (``content_hash`` equal), dismissed ones included; none when the
    listing matched no stored posting (``content_hash`` None).

    ``posting`` is as ``matching_row`` found it. An application is never
    revived or handed over: one within the window makes ``turned_down``, and one
    from before it never matches, so its posting doesn't come here.
    """
    holder = next((row for row in posting if row.dismissed_at is None), None)
    listed_holder = holder if holder is not None and is_listed(holder, now) else None
    turned_down = any(suppresses(row, now) for row in posting)

    if own is None:
        if listed_holder is not None:
            take_over = listed_holder.promoted_application_id is None and outranks(source, listed_holder.source)
            return "confirm_take_over" if take_over else "confirm"
        if turned_down:
            return "skip"
        return "insert" if holder is None else "revive"

    if own.dismissed_at is not None or (content_hash is not None and own.content_hash == content_hash):
        return "refresh"
    if holder is None:
        return "refresh" if is_kept(own) or not turned_down else "retire"
    if is_kept(own) and (listed_holder is not None or turned_down):
        # Never retired; another row holds the posting.
        return "refresh_without_hash"
    if listed_holder is not None:
        if is_kept(listed_holder) or not outranks(own.source, listed_holder.source):
            return "retire_confirm"
        return "hand_over"
    if turned_down and not is_kept(own):
        return "retire"
    # The holder has expired or closed: it hands the posting over.
    return "hand_over"

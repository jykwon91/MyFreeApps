"""Fingerprint stored discovered jobs and retire the duplicate copies

Revision ID: postfp261222
Revises: salcur261221
Create Date: 2026-12-22

``discovered_jobs.content_hash`` was never written, so the same posting listed
by several JSearch publishers (or reposted) was stored once per id: up to 7
copies of one posting on production. This adds ``fingerprint`` (company, title,
location bucket: the rows a listing may be a copy of) and, for stored rows:

1. gives every row its fingerprint;
2. within one user's rows of one fingerprint, groups the copies of one posting:
   a row is a copy of a posting when its description matches
   (``descriptions_match``) that of the posting's kept row or of a recent
   dismissal of it, as the app compares a fetched listing (``_postings``). A row
   turned down more than 90 days ago (dismissed, or applied and not listed
   since) holds back nothing, as in the app, and a dismissed one is a posting
   of its own. A row whose
   description is missing or too short to compare is a posting of its own, so
   it is never expired on the coarse match alone. An agency's or a big
   employer's two requisitions of one title stay two postings;
3. gives each posting a ``content_hash`` (the fingerprint, or for a further
   posting of the same fingerprint ``sha256(fingerprint:<its best row's id>)``)
   and keeps one undismissed row of it, as ``uq_discovered_user_content_hash``
   requires:
   - the one kept: applied, else saved, else still listed, else from the
     company's own board, else scored, else the newest;
   - dismissed copies keep the hash (the index skips them);
   - when a copy was dismissed or applied to within the last 90 days and none
     is saved or applied, no copy is kept: the user turned the posting down;
   - a saved or applied copy that isn't kept stays as it is, with no hash;
   - every other copy is expired, with no hash. Nothing is deleted, and no other
     table has a foreign key to ``discovered_jobs``.

Frozen: the fingerprint, description match and policy this computes with are
copied at fingerprint ``v1`` into ``alembic/frozen/posting_dedup_v1.py`` rather
than imported from ``app``, so a later change to the app's code can neither
break this revision nor change what it wrote. ``tests/test_posting_fingerprint_golden.py``
pins the digests and ``tests/test_posting_twin_policy.py`` checks this copy
agrees with ``app.core``.

Idempotent for a given moment: a second run makes the same groups and writes
nothing, except where the 90-day window has moved on in between.

``updated_at`` is left as it was: the 90-day window reads it as "last listed".

Downgrade drops ``fingerprint`` and clears ``content_hash``. The copies this
expired stay expired; they are the rows whose ``expired_at`` is this
migration's ``now()`` (one value for the whole run, logged below), and can be
brought back with ``UPDATE discovered_jobs SET expired_at = NULL WHERE
expired_at = '<logged time>'``. ``plan()`` is a pure function: run it over a
read-only ``SELECT`` of the table to see what an upgrade would do.
"""
import importlib.util
import logging
from collections import defaultdict
from collections.abc import Mapping, Sequence
from datetime import datetime
from pathlib import Path
from types import ModuleType
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "postfp261222"
down_revision: str | None = "salcur261221"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")


def _load_frozen() -> ModuleType:
    """``alembic/frozen/posting_dedup_v1.py``: loaded by path (``alembic`` is the library's name)."""
    path = Path(__file__).resolve().parents[1] / "frozen" / "posting_dedup_v1.py"
    spec = importlib.util.spec_from_file_location("posting_dedup_v1", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"can't load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_V1 = _load_frozen()
fingerprint, cluster_hash = _V1.fingerprint, _V1.cluster_hash
word_pairs, pairs_match = _V1.word_pairs, _V1.pairs_match
is_kept, is_turned_down, suppresses, keeper_rank = _V1.is_kept, _V1.is_turned_down, _V1.suppresses, _V1.keeper_rank

# ---------------------------------------------------------------------------
# The backfill
# ---------------------------------------------------------------------------

_ROWS = sa.text(
    """
    SELECT id, user_id, source, title, company_name, location, remote_type, description,
           fingerprint, content_hash, dismissed_at, saved_at, saved_before_dismissed_at,
           promoted_application_id, promoted_at, score, expired_at, source_expires_at,
           discovered_at, updated_at
    FROM discovered_jobs
    """
)
_CLEAR_HASH = sa.text("UPDATE discovered_jobs SET content_hash = NULL WHERE id = :id")
_WRITE = sa.text(
    """
    UPDATE discovered_jobs
    SET fingerprint = :fingerprint, content_hash = :content_hash,
        expired_at = COALESCE(expired_at, :expired_at)
    WHERE id = :id
    """
)


def plan(rows: Sequence[Mapping[str, Any]], now: datetime) -> dict[Any, tuple[str | None, str | None, bool]]:
    """Each row's id -> (fingerprint, content_hash, whether it is expired as a copy)."""
    groups: dict[tuple[Any, str], list[Mapping[str, Any]]] = defaultdict(list)
    target: dict[Any, tuple[str | None, str | None, bool]] = {}
    for row in rows:
        value = fingerprint(row["company_name"], row["title"], row["location"], row["remote_type"])
        target[row["id"]] = (value, None, False)
        if value is not None:
            groups[(row["user_id"], value)].append(row)

    for (_, value), group in groups.items():
        for index, posting in enumerate(_postings(group, now)):
            content_hash = value if index == 0 else cluster_hash(value, posting[0]["id"])
            for row_id, (hashed, expire) in _keep_one(posting, content_hash, now).items():
                target[row_id] = (value, hashed, expire)
    return target


Row = Mapping[str, Any]


def _postings(
    group: Sequence[Row], now: datetime, joined: dict[Any, Row] | None = None,
) -> list[list[Row]]:
    """The rows of one fingerprint grouped into postings, as the app would have stored them.

    Each row joins the posting of the best-ranked hash-holding row its
    description matches, as ``posting_twin_policy.matching_row`` places a
    fetched listing; otherwise it starts one. Hash-holding rows: dismissed ones
    turned down within the window, and a posting's keeper unless it was turned
    down (applied) before the window, which the app's ``matching_row`` leaves
    out too. So the keeper is known when a row is placed: the dismissals that
    turn a posting down go first, then the rest best-ranked first (kept rows
    rank first), and a posting's first undismissed row holds only if it will be
    kept. A copy never joins through a row that ends up expired. A dismissal
    outside the window is a posting of its own: the app gave a later listing a
    hash of its own rather than that dismissal's. ``joined``, if given, gets
    each joining row's id -> the row it matched.
    """
    postings: list[list[Row]] = []
    holders: list[tuple[tuple[object, ...], frozenset[tuple[str, str]], int, Row]] = []  # rank, pairs, posting, row
    turned_down: list[bool] = []
    ordered = sorted(group, key=lambda row: (
        not (row["dismissed_at"] is not None and suppresses(row, now)), keeper_rank(row, now),
    ))
    for row in ordered:
        pairs = word_pairs(row["description"])
        stale_dismissal = row["dismissed_at"] is not None and not suppresses(row, now)
        matched = [] if stale_dismissal else [
            (rank, index, holder)
            for rank, holder_pairs, index, holder in holders if pairs_match(pairs, holder_pairs)
        ]
        if matched:
            _, index, holder = min(matched, key=lambda match: (match[0], match[1]))
            if joined is not None:
                joined[row["id"]] = holder
        else:
            index = len(postings)
            postings.append([])
            turned_down.append(False)
        posting = postings[index]
        if row["dismissed_at"] is not None:
            holds = suppresses(row, now)
        else:
            first = all(other["dismissed_at"] is not None for other in posting)
            # As the app: a row turned down before the window holds nothing back.
            recent = not is_turned_down(row) or suppresses(row, now)
            holds = first and recent and (is_kept(row) or not turned_down[index])
        turned_down[index] = turned_down[index] or suppresses(row, now)
        if holds:
            holders.append((keeper_rank(row, now), pairs, index, row))
        posting.append(row)
    return postings


def _keep_one(posting: Sequence[Row], content_hash: str, now: datetime) -> dict[Any, tuple[str | None, bool]]:
    """Row id -> (its content_hash, whether it is expired) for the rows of one posting."""
    undismissed = [row for row in posting if row["dismissed_at"] is None]
    kept_by_user = any(is_kept(row) for row in undismissed)
    turned_down = any(suppresses(row, now) for row in posting)
    keeper = (
        min(undismissed, key=lambda row: keeper_rank(row, now))
        if undismissed and (kept_by_user or not turned_down) else None
    )
    decided: dict[Any, tuple[str | None, bool]] = {}
    for row in posting:
        if row["dismissed_at"] is not None or row is keeper:
            decided[row["id"]] = (content_hash, False)
        else:
            decided[row["id"]] = (None, not is_kept(row))
    return decided


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        # Fail the deploy rather than queue behind a fetch and hold up the API behind this.
        op.execute("SET LOCAL lock_timeout = '5s'")
    # Holds ACCESS EXCLUSIVE on the table until commit: reads and fetch writes wait
    # for the backfill, so no fetch writes a copy the plan didn't see.
    # IF NOT EXISTS: a rerun (see the idempotency note) recomputes rather than fails.
    op.execute("ALTER TABLE discovered_jobs ADD COLUMN IF NOT EXISTS fingerprint VARCHAR(64)")
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_discovered_user_fingerprint ON discovered_jobs (user_id, fingerprint) "
        "WHERE fingerprint IS NOT NULL"
    )
    rows = bind.execute(_ROWS).mappings().all()
    now = bind.execute(sa.text("SELECT now()")).scalar_one()
    target = plan(rows, now)

    changes = []
    for row in rows:
        value, content_hash, copy = target[row["id"]]
        expire = copy and row["expired_at"] is None
        if value != row["fingerprint"] or content_hash != row["content_hash"] or expire:
            changes.append((row, value, content_hash, expire))
    # Free every hash that moves before any is written, so the unique index never sees two holders.
    moving = [
        {"id": row["id"]} for row, _, content_hash, _ in changes
        if row["content_hash"] is not None and content_hash != row["content_hash"]
    ]
    if moving:
        bind.execute(_CLEAR_HASH, moving)
    if changes:
        bind.execute(_WRITE, [
            {"id": row["id"], "fingerprint": value, "content_hash": content_hash,
             "expired_at": now if expire else None}
            for row, value, content_hash, expire in changes
        ])
    logger.info(
        "Fingerprinted %d discovered job(s); expired %d duplicate copies at %s",
        sum(1 for value, _, _ in target.values() if value is not None),
        sum(1 for *_, expire in changes if expire),
        now.isoformat(),
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_discovered_user_fingerprint")
    op.execute("ALTER TABLE discovered_jobs DROP COLUMN IF EXISTS fingerprint")
    op.execute("UPDATE discovered_jobs SET content_hash = NULL WHERE content_hash IS NOT NULL")

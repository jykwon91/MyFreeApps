"""Fingerprint stored discovered jobs and retire the duplicate copies

Revision ID: postfp261222
Revises: salcur261221
Create Date: 2026-12-22

``discovered_jobs.content_hash`` was never written, so the same posting listed
by several JSearch publishers (or reposted) was stored once per id: up to 7
copies of one posting on production. Fetches now write ``posting_fingerprint``;
this gives every stored row its fingerprint, and per user and fingerprint keeps
one undismissed row, as ``uq_discovered_user_content_hash`` requires:

- the one kept: applied, else saved, else still listed, else from the company's
  own board, else scored, else the newest;
- a dismissed copy keeps the fingerprint (the index skips dismissed rows), so a
  later listing of the posting stays out of the inbox;
- when a copy was dismissed and none was saved or applied, no copy is kept: the
  user turned the posting down;
- a copy the user saved or applied to that isn't kept stays as it is, without a
  fingerprint: no saved or applied row is changed;
- every other copy is expired, without a fingerprint. Nothing is deleted, and no
  other table points at ``discovered_jobs`` (applications link by
  ``promoted_application_id`` on this table, analyses by URL).

Idempotent: a second run computes the same plan and writes nothing. The
downgrade clears every fingerprint, which the earlier code never wrote or read;
the expired copies stay expired (they were duplicates, and the earlier code
brings one back when its own id is fetched again).
"""
import logging
from collections import defaultdict
from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any

import sqlalchemy as sa
from alembic import op

from app.core.discovery_source_rank import COMPANY_BOARD_SOURCES
from app.core.posting_fingerprint import posting_fingerprint

revision: str = "postfp261222"
down_revision: str | None = "salcur261221"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")

_ROWS = sa.text(
    """
    SELECT id, user_id, source, title, company_name, location, remote_type, content_hash,
           dismissed_at, saved_at, promoted_application_id, score, expired_at,
           source_expires_at, discovered_at
    FROM discovered_jobs
    """
)
_CLEAR_HASH = sa.text("UPDATE discovered_jobs SET content_hash = NULL WHERE id = :id")
_WRITE = sa.text(
    """
    UPDATE discovered_jobs
    SET content_hash = :content_hash, expired_at = COALESCE(expired_at, :expired_at), updated_at = :now
    WHERE id = :id
    """
)


def plan(rows: Sequence[Mapping[str, Any]], now: datetime) -> dict[Any, tuple[str | None, bool]]:
    """Each row's id → (its fingerprint after the backfill, whether it is expired as a copy)."""
    clusters: dict[tuple[Any, str], list[Mapping[str, Any]]] = defaultdict(list)
    target: dict[Any, tuple[str | None, bool]] = {}
    for row in rows:
        fingerprint = posting_fingerprint(row["company_name"], row["title"], row["location"], row["remote_type"])
        target[row["id"]] = (fingerprint, False)
        if fingerprint is not None:
            clusters[(row["user_id"], fingerprint)].append(row)

    for cluster in clusters.values():
        undismissed = [row for row in cluster if row["dismissed_at"] is None]
        kept_by_user = [row for row in undismissed if _kept(row)]
        turned_down = len(undismissed) < len(cluster)
        keeper = (
            min(undismissed, key=lambda row: _keeper_rank(row, now))
            if undismissed and (kept_by_user or not turned_down) else None
        )
        for row in undismissed:
            if row is keeper:
                continue
            target[row["id"]] = (None, not _kept(row))
    return target


def _kept(row: Mapping[str, Any]) -> bool:
    return row["saved_at"] is not None or row["promoted_application_id"] is not None


def _keeper_rank(row: Mapping[str, Any], now: datetime) -> tuple[Any, ...]:
    listed = row["expired_at"] is None and (row["source_expires_at"] is None or row["source_expires_at"] >= now)
    return (
        row["promoted_application_id"] is None,
        row["saved_at"] is None,
        not listed,
        row["source"] not in COMPANY_BOARD_SOURCES,
        row["score"] is None,
        -row["discovered_at"].timestamp(),
        str(row["id"]),
    )


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        # Fail the deploy rather than queue behind a fetch and hold up the API behind this.
        op.execute("SET LOCAL lock_timeout = '5s'")
        # Reads go on; a fetch can't write a copy the plan didn't see.
        op.execute("LOCK TABLE discovered_jobs IN SHARE ROW EXCLUSIVE MODE")
    rows = bind.execute(_ROWS).mappings().all()
    now = bind.execute(sa.text("SELECT now()")).scalar_one()
    target = plan(rows, now)

    changes: list[tuple[Mapping[str, Any], str | None, bool]] = []
    for row in rows:
        fingerprint, copy = target[row["id"]]
        expire = copy and row["expired_at"] is None
        if fingerprint != row["content_hash"] or expire:
            changes.append((row, fingerprint, expire))
    # Free every fingerprint that moves before any is written, so the unique index never sees two holders.
    for row, fingerprint, _ in changes:
        if row["content_hash"] is not None and fingerprint != row["content_hash"]:
            bind.execute(_CLEAR_HASH, {"id": row["id"]})
    for row, fingerprint, expire in changes:
        bind.execute(_WRITE, {
            "id": row["id"], "content_hash": fingerprint, "expired_at": now if expire else None, "now": now,
        })
    logger.info(
        "Fingerprinted %d discovered job(s); expired %d duplicate copies",
        sum(1 for fingerprint, _ in target.values() if fingerprint is not None),
        sum(1 for _, _, expire in changes if expire),
    )


def downgrade() -> None:
    op.execute("UPDATE discovered_jobs SET content_hash = NULL WHERE content_hash IS NOT NULL")

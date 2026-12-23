r"""Dry run of the ``postfp261222`` backfill: what it would fingerprint, merge and expire.

Read-only: the connection is opened with ``default_transaction_read_only``, so
any write fails. It reads no ``fingerprint`` column, so it runs against the
database before the upgrade, and needs only sqlalchemy and psycopg2 from the
image. Run it before merging, from the CURRENT image with this revision's
files mounted at /dryrun, and without the image's entrypoint (which runs
``alembic upgrade head`` first). Run it as the deploy user (git refuses root
there). ``IMAGE_TAG`` must name the running image: without it compose falls
back to a stale or missing ``:latest``. Archive the checked SHA, not FETCH_HEAD,
which a deploy's fetch can move meanwhile.

    C="docker compose --project-directory /srv/myfreeapps/apps/myjobhunter \
        -f /srv/myfreeapps/apps/myjobhunter/docker-compose.yml"
    IMG=$(docker inspect -f '{{.Config.Image}}' "$($C ps -q api)") && export IMAGE_TAG="${IMG##*:}" \
        && [ -n "$IMAGE_TAG" ] && echo "running: $IMAGE_TAG"
    HEAD_SHA=<the PR's head SHA>
    cd /srv/myfreeapps && git fetch origin pull/3283/head && SHA=$(git rev-parse FETCH_HEAD) \
        && [ "$SHA" = "$HEAD_SHA" ] && echo ok
    D=$(mktemp -d /tmp/dedup.XXXX)
    git archive "$SHA" apps/myjobhunter/backend/scripts/ops apps/myjobhunter/backend/alembic/frozen \
        apps/myjobhunter/backend/alembic/versions/postfp261222_backfill_discovered_job_content_hash.py \
        | tar -x -C "$D"
    $C run --rm --no-deps -v "$D/apps/myjobhunter/backend:/dryrun" --entrypoint python migrate \
        /dryrun/scripts/ops/dedup_dry_run.py --output /dryrun/report.txt

The per-row and per-merge lines (company, title, external ids: user data) go
only to ``--output``; stdout, which the log shipper collects from the
container, gets just the summary. Read ``$D/apps/myjobhunter/backend/report.txt``,
then ``rm -rf "$D"``.

The report has one line per row (company, title, fingerprint, hash, EXPIRE),
then one line per merge with the containment it rests on, flagged
``SHORT-TEXT MERGE`` (the shorter text under 60 word pairs, or under half the
other's) or ``NEAR-THRESHOLD MERGE`` (containment under 0.90: an employer's
template may be doing the matching).

One-off: delete it once ``postfp261222`` has run in production.
"""
from __future__ import annotations

import argparse
import importlib.util
import os
import sys
import time
from collections import defaultdict
from collections.abc import Mapping, Sequence
from pathlib import Path
from types import ModuleType
from typing import Any

import sqlalchemy as sa
from sqlalchemy.engine import make_url

_REVISION = (
    Path(__file__).resolve().parents[2] / "alembic" / "versions"
    / "postfp261222_backfill_discovered_job_content_hash.py"
)
# The columns ``plan`` reads, as they exist before the upgrade.
_ROWS = sa.text(
    """
    SELECT id, user_id, source, source_external_id, title, company_name, location, remote_type,
           description, content_hash, dismissed_at, saved_at, saved_before_dismissed_at,
           promoted_application_id, promoted_at, score, expired_at, source_expires_at,
           discovered_at, updated_at
    FROM discovered_jobs
    ORDER BY user_id, company_name, title
    """
)
_SHORT_TEXT_PAIRS = 60
_SHORT_TEXT_RATIO = 0.5
_NEAR_THRESHOLD = 0.90


def load_revision() -> ModuleType:
    spec = importlib.util.spec_from_file_location("postfp261222", _REVISION)
    if spec is None or spec.loader is None:
        raise SystemExit(f"can't load {_REVISION}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read_only_engine(url: str) -> sa.Engine:
    """A sync engine whose every transaction is read-only (enforced by the server)."""
    return sa.create_engine(
        make_url(url).set(drivername="postgresql+psycopg2"),
        connect_args={"options": "-c default_transaction_read_only=on"},
    )


def report(rows: Sequence[Mapping[str, Any]], now: Any, revision: ModuleType) -> tuple[list[str], str]:
    """The dry run's detail lines (one per row, one per merge) and its summary line."""
    started = time.monotonic()
    target = revision.plan(rows, now)
    plan_seconds = time.monotonic() - started
    lines = []
    for row in rows:
        value, content_hash, expire = target[row["id"]]
        lines.append(" | ".join((
            str(row["company_name"])[:40], str(row["title"])[:60], (value or "-")[:12],
            (content_hash or "-")[:12], "EXPIRE" if expire and row["expired_at"] is None else "",
        )))

    groups: dict[tuple[Any, str], list[Mapping[str, Any]]] = defaultdict(list)
    for row in rows:
        value = target[row["id"]][0]
        if value is not None:
            groups[(row["user_id"], value)].append(row)
    postings = 0
    joined: dict[Any, Mapping[str, Any]] = {}
    for group in groups.values():
        postings += len(revision._postings(group, now, joined))
    by_id = {row["id"]: row for row in rows}
    merges = [_merge_line(by_id[row_id], holder, revision) for row_id, holder in joined.items()]
    lines += merges

    expired = sum(1 for row in rows if target[row["id"]][2] and row["expired_at"] is None)
    summary = (
        f"rows={len(rows)} fingerprinted={sum(1 for v, _, _ in target.values() if v is not None)} "
        f"postings={postings} merged={len(joined)} would_expire={expired} "
        f"short_text={sum(line.startswith('SHORT-TEXT') for line in merges)} "
        f"near_threshold={sum(line.startswith('NEAR-THRESHOLD') for line in merges)} "
        f"users={len({row['user_id'] for row in rows})} plan_seconds={plan_seconds:.2f}"
    )
    return lines, summary


def _merge_line(row: Mapping[str, Any], holder: Mapping[str, Any], revision: ModuleType) -> str:
    pairs, holder_pairs = revision.word_pairs(row["description"]), revision.word_pairs(holder["description"])
    shorter, longer = sorted((pairs, holder_pairs), key=len)
    containment = len(shorter & longer) / len(shorter)
    if len(shorter) < _SHORT_TEXT_PAIRS or len(shorter) < _SHORT_TEXT_RATIO * len(longer):
        flag = "SHORT-TEXT MERGE"
    elif containment < _NEAR_THRESHOLD:
        flag = "NEAR-THRESHOLD MERGE"
    else:
        flag = "MERGE"
    return (
        f"{flag}: {row['source_external_id']} into {holder['source_external_id']} "
        f"({row['company_name']} / {row['title']}): containment {containment:.2f}, "
        f"{len(shorter)} vs {len(longer)} word pairs"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL"), help="default: $DATABASE_URL")
    parser.add_argument("--output", required=True, type=Path, help="file for the per-row and per-merge lines")
    args = parser.parse_args(argv)
    if not args.database_url:
        parser.error("no --database-url and no DATABASE_URL in the environment")
    revision = load_revision()
    engine = read_only_engine(args.database_url)
    try:
        with engine.connect() as conn:
            rows = conn.execute(_ROWS).mappings().all()
            now = conn.execute(sa.text("SELECT now()")).scalar_one()
    finally:
        engine.dispose()
    lines, summary = report(rows, now, revision)
    args.output.write_text("\n".join([*lines, summary]) + "\n")
    print(summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())

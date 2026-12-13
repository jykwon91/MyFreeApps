"""Rebuild the text indexes left over from the musl-based Postgres image

Revision ID: collrepair261213
Revises: discid261213
Create Date: 2026-12-13

The database volume was created under ``postgres:16-alpine`` (musl) and moved
to ``pgvector/pgvector:pg16`` (glibc) on 2026-05-11. The two sort text
differently, so btree indexes built before the move no longer match the order
Postgres now searches them in: lookups miss rows that are there, and a unique
index lets a second copy in. In production that left duplicate
``(user_id, source, source_external_id)`` postings in ``discovered_jobs``.

This PERMANENTLY DELETES the extra copies, keeping the scored row, else the
most recently updated one. It aborts, deleting nothing, if a row it would
delete was saved, dismissed or promoted. It then rebuilds every index that
depends on a collatable column, inside the same transaction. On a database
with no duplicates it only rebuilds indexes.
"""
import logging
import uuid
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "collrepair261213"
down_revision: str | None = "discid261213"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")

# A damaged index must not be what decides whether two rows share a key.
_INDEX_SCAN_SETTINGS = ("enable_indexscan", "enable_indexonlyscan", "enable_bitmapscan")

_EXTRA_COPIES = sa.text(
    """
    SELECT id,
           num_nonnulls(
               saved_at, saved_before_dismissed_at, dismissed_at,
               dismissed_reason, promoted_application_id, promoted_at
           ) > 0 AS triaged
    FROM (
        SELECT discovered_jobs.*,
               row_number() OVER (
                   PARTITION BY user_id, source, source_external_id
                   ORDER BY (score IS NOT NULL) DESC, updated_at DESC NULLS LAST, id
               ) AS copy_number
        FROM discovered_jobs
    ) AS copies
    WHERE copy_number > 1
    ORDER BY id
    """
)

_DELETE_ROWS = sa.text("DELETE FROM discovered_jobs WHERE id IN :ids").bindparams(
    sa.bindparam("ids", expanding=True)
)

# Both tests are needed: ``indcollation`` covers key columns, including the
# indexes behind primary key and unique constraints, and ``pg_depend`` covers
# columns an index only names in an expression or a WHERE clause.
_COLLATABLE_INDEXES = sa.text(
    """
    SELECT format('%I.%I', n.nspname, i.relname)
    FROM pg_index x
    JOIN pg_class i ON i.oid = x.indexrelid
    JOIN pg_class t ON t.oid = x.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = current_schema()
      AND i.relkind = 'i'
      AND (
          EXISTS (
              SELECT 1 FROM unnest(x.indcollation::oid[]) AS key_collation
              WHERE key_collation <> 0
          )
          OR EXISTS (
              SELECT 1
              FROM pg_depend d
              JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
              WHERE d.classid = 'pg_class'::regclass
                AND d.objid = x.indexrelid
                AND d.refclassid = 'pg_class'::regclass
                AND d.refobjid = x.indrelid
                AND a.attcollation <> 0
          )
      )
    ORDER BY 1
    """
)


def delete_duplicate_postings(connection: sa.Connection) -> list[uuid.UUID]:
    """Delete all but one row per dedup key and return the ids deleted."""
    # No save, dismiss or promote may land between the check and the delete.
    connection.execute(sa.text("LOCK TABLE discovered_jobs IN SHARE ROW EXCLUSIVE MODE"))
    for setting in _INDEX_SCAN_SETTINGS:
        connection.execute(sa.text(f"SET LOCAL {setting} = off"))

    extras = connection.execute(_EXTRA_COPIES).all()
    triaged = [str(row.id) for row in extras if row.triaged]
    if triaged:
        raise RuntimeError(
            "Refusing to delete duplicate discovered_jobs rows that were saved, "
            f"dismissed or promoted: {', '.join(triaged)}. Nothing was changed. "
            "Resolve those rows by hand, then run the migration again."
        )
    ids = [row.id for row in extras]
    if ids:
        connection.execute(_DELETE_ROWS, {"ids": ids})
    logger.info(
        "Deleted %d duplicate discovered_jobs rows: %s",
        len(ids),
        ", ".join(str(row_id) for row_id in ids),
    )

    for setting in _INDEX_SCAN_SETTINGS:
        connection.execute(sa.text(f"SET LOCAL {setting} TO DEFAULT"))
    return ids


def rebuild_collatable_indexes(connection: sa.Connection) -> list[str]:
    """``REINDEX`` every index in the app's schema that sorts or filters on text."""
    names = list(connection.execute(_COLLATABLE_INDEXES).scalars())
    for name in names:
        connection.execute(sa.text(f"REINDEX INDEX {name}"))
    logger.info("Rebuilt %d indexes on collatable columns", len(names))
    return names


def repair(connection: sa.Connection) -> None:
    # Duplicates first: a unique index can't be rebuilt while they exist.
    delete_duplicate_postings(connection)
    rebuild_collatable_indexes(connection)


def upgrade() -> None:
    repair(op.get_bind())


def downgrade() -> None:
    """Nothing to undo: rebuilt indexes stay valid and deleted copies are gone."""

"""Do the partial-index conditions the models declare match the ones the migrated database has?

Alembic's ``compare_metadata`` matches an index by name, columns and uniqueness, but not its ``WHERE``: change a
model's ``postgresql_where`` (or drop it, or add one the migration never created) and every other test passes
while production keeps the old condition, so a "unique among the live rows" rule quietly covers other rows.

The model's condition is deparsed by Postgres itself, the way ``check_constraint_drift`` does a CHECK: it is
put on an index of a throwaway TEMP copy of the table (``LIKE``), inside a savepoint that is rolled back, and read
back with ``pg_get_expr``. The database's own indexes are read with the same function, so both sides come from
one deparser and only a real difference (a different value, column, operator, grouping or cast) remains, never
a respelling (``= false`` against ``NOT is_x``, redundant parentheses). ``LIKE`` takes a brief ACCESS SHARE lock on the
real table; the rollback releases it.

Only an index the database already has, by name, is compared: a missing or extra index is alembic's to report.
Tables in the default schema only: a model table with a ``schema`` is refused.
"""
from __future__ import annotations

from sqlalchemy import Index, MetaData, text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import DBAPIError

from platform_shared.testing.include_object_hook import IncludeObject
from platform_shared.testing.index_predicate_finding import IndexPredicateFinding
from platform_shared.testing.model_sql_text import inlined_unqualified_sql

_PROBE_INDEX = "__index_probe_ix"
_DATABASE_PREDICATES = text(
    """
    SELECT tbl.relname, idx.relname, pg_get_expr(ind.indpred, ind.indrelid)
    FROM pg_index ind
    JOIN pg_class idx ON idx.oid = ind.indexrelid
    JOIN pg_class tbl ON tbl.oid = ind.indrelid
    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
    WHERE ns.nspname = current_schema()
    """
)
_PROBE_PREDICATE = text(f"SELECT pg_get_expr(indpred, indrelid) FROM pg_index WHERE indexrelid = 'pg_temp.{_PROBE_INDEX}'::regclass")


def database_index_predicates(connection: Connection) -> dict[tuple[str, str], str | None]:
    """``(table, index name)`` to the index's ``WHERE`` as Postgres writes it (None for a full index), in the current schema."""
    return {(table, index): predicate for table, index, predicate in connection.execute(_DATABASE_PREDICATES)}


def deparsed_model_predicate(connection: Connection, table: str, predicate: str) -> str | None:
    """How Postgres writes ``predicate`` as an index condition on ``table``; None if it can't (no such table or column)."""
    quoted = table.replace('"', '""')
    savepoint = connection.begin_nested()
    try:
        # Named after the real table (pg_temp shadows it), so a condition that qualifies its columns parses.
        connection.exec_driver_sql(f'CREATE TEMP TABLE "{quoted}" (LIKE "{quoted}")')
        connection.exec_driver_sql(f'CREATE INDEX {_PROBE_INDEX} ON "{quoted}" ((1)) WHERE {predicate}')
        return connection.execute(_PROBE_PREDICATE).scalar_one()
    except DBAPIError:
        return None
    finally:
        savepoint.rollback()


def _model_predicate(index: Index) -> str | None:
    where = index.dialect_options["postgresql"]["where"]
    return None if where is None else inlined_unqualified_sql(where)


def index_predicate_findings(
    connection: Connection, metadata: MetaData, include_object: IncludeObject | None = None
) -> list[IndexPredicateFinding]:
    """Each named model index whose ``WHERE`` differs from the database's, with both texts.

    A model condition Postgres refuses on the database's table (a column it lacks, a type error, a function that
    isn't immutable, an enum value the type lacks) is a difference even against a full index.
    ``include_object`` is alembic's hook: an index it refuses, or one of a table it refuses, is skipped. Nothing is
    compared on another dialect.
    """
    if connection.dialect.name != "postgresql":
        return []
    database = database_index_predicates(connection)
    findings: list[IndexPredicateFinding] = []
    for table in metadata.sorted_tables:
        if table.schema is not None:
            raise ValueError(f"{table.schema}.{table.name}: schema-qualified tables aren't supported by the index predicate comparison")
        if include_object is not None and not include_object(table, table.name, "table", False, None):
            continue
        for index in sorted(table.indexes, key=lambda candidate: str(candidate.name)):
            key = (table.name, str(index.name))
            if index.name is None or key not in database:
                continue
            if include_object is not None and not include_object(index, index.name, "index", False, None):
                continue
            model = _model_predicate(index)
            deparsed = None if model is None else deparsed_model_predicate(connection, table.name, model)
            rejected = model is not None and deparsed is None
            if rejected or deparsed != database[key]:
                findings.append(IndexPredicateFinding(table.name, index.name, deparsed or model, database[key], rejected))
    return findings

"""Do the CHECK constraints a model declares match the ones its migrated database has?

Alembic's ``compare_metadata`` compares columns, indexes and foreign keys but not what a CHECK says, so a
value added to (or dropped from) a model's ``CheckConstraint`` with no migration, or a migration that
forgets a value the model allows, passes every other test and fails in production on the first insert.

The model's condition is deparsed by Postgres itself: it is added as a CHECK to a throwaway TEMP copy of the
table (``LIKE``), inside a savepoint that is rolled back, and read back with ``pg_get_constraintdef``. Both
sides then come from the same deparser, so only a real difference remains (a different grouping, comparison,
cast, literal or value list). ``LIKE`` takes a brief ACCESS SHARE lock on the real table; the savepoint's
rollback releases it, and nothing is held afterwards.

A CHECK only the database has fails too, unless the caller lists it with a reason: a guard added by a migration
and never put on the model is invisible to a suite that builds its tables from the models.

Tables in the default schema only: a model table with a ``schema`` is refused by ``model_check_texts``.
"""
from __future__ import annotations

import asyncio
from collections.abc import Mapping

from sqlalchemy import CheckConstraint, Column, MetaData, column, text
from sqlalchemy.dialects.postgresql import asyncpg
from sqlalchemy.engine import Connection
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.sql.visitors import replacement_traverse

from platform_shared.testing.check_constraint_text import canonical_definition
from platform_shared.testing.check_drift_finding import CheckDriftFinding

_PROBE = "__check_probe"
_DATABASE_CHECKS = text(
    """
    SELECT cls.relname, con.conname, pg_get_constraintdef(con.oid)
    FROM pg_constraint con
    JOIN pg_class cls ON cls.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cls.relnamespace
    WHERE con.contype = 'c' AND ns.nspname = current_schema()
    """
)
_PROBE_DEFINITION = text(
    "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
    f"WHERE conname = '{_PROBE}' AND conrelid = 'pg_temp.{_PROBE}'::regclass"
)


def model_check_texts(metadata: MetaData) -> dict[tuple[str, str], str]:
    """``(table, constraint name)`` to the condition, for every named CHECK the models declare."""
    found: dict[tuple[str, str], str] = {}
    for table in metadata.tables.values():
        if table.schema is not None:
            raise ValueError(f"{table.schema}.{table.name}: schema-qualified tables aren't supported by the CHECK comparison")
        for constraint in table.constraints:
            if isinstance(constraint, CheckConstraint) and constraint.name:
                found[(table.name, str(constraint.name))] = _condition_text(constraint)
    return found


def _condition_text(constraint: CheckConstraint) -> str:
    """The condition as SQL text: columns unqualified (the probe table has no other name) and values inlined."""
    unqualified = replacement_traverse(
        constraint.sqltext, {}, lambda element: column(element.name) if isinstance(element, Column) else None
    )
    return str(unqualified.compile(dialect=asyncpg.dialect(), compile_kwargs={"literal_binds": True}))


def database_check_texts(connection: Connection) -> dict[tuple[str, str], str]:
    """``(table, constraint name)`` to ``pg_get_constraintdef``, for every CHECK in the current schema."""
    return {(table, name): definition for table, name, definition in connection.execute(_DATABASE_CHECKS)}


def deparsed_model_check(connection: Connection, table: str, condition: str) -> str | None:
    """How Postgres writes ``condition`` as a CHECK on ``table``; None if it can't (no such table or column)."""
    quoted = table.replace('"', '""')
    savepoint = connection.begin_nested()
    try:
        connection.exec_driver_sql(
            f'CREATE TEMP TABLE {_PROBE} (LIKE "{quoted}", CONSTRAINT {_PROBE} CHECK ({condition}))'
        )
        return str(connection.execute(_PROBE_DEFINITION).scalar_one())
    except DBAPIError:
        return None
    finally:
        savepoint.rollback()


def find_check_drift(
    model: Mapping[tuple[str, str], str],
    connection: Connection,
    database_only: Mapping[tuple[str, str], str] | None = None,
) -> list[CheckDriftFinding]:
    """Every model CHECK the database lacks or words differently, or that Postgres can't read on its table,
    and every database CHECK the models don't declare.

    ``database_only`` names the CHECKs that deliberately live only in a migration, each with its reason. An entry
    the database no longer has, or that a model now declares, is a finding too, so the list can't go stale. A blank
    reason is a ``ValueError``.
    """
    allowed = database_only or {}
    unexplained = sorted(key for key, reason in allowed.items() if not reason.strip())
    if unexplained:
        raise ValueError(f"database-only CHECKs need a reason: {unexplained}")
    database = database_check_texts(connection)
    findings: list[CheckDriftFinding] = []
    for key, stored in sorted(database.items()):
        if key not in model and key not in allowed:
            findings.append(CheckDriftFinding(key[0], key[1], None, stored))
    for key in sorted(allowed):
        if key not in database or key in model:
            reason = "the models now declare it" if key in model else "the database no longer has it"
            findings.append(CheckDriftFinding(key[0], key[1], None, database.get(key), f"listed as database-only, but {reason}"))
    for (table, constraint), condition in sorted(model.items()):
        stored = database.get((table, constraint))
        deparsed = deparsed_model_check(connection, table, condition)
        if stored is None or deparsed is None or canonical_definition(deparsed) != canonical_definition(stored):
            findings.append(CheckDriftFinding(table, constraint, deparsed or condition, stored))
    return findings


async def _findings(
    metadata: MetaData, url: str, database_only: Mapping[tuple[str, str], str] | None
) -> list[CheckDriftFinding]:
    engine = create_async_engine(url)
    try:
        async with engine.connect() as connection:
            return await connection.run_sync(lambda sync: find_check_drift(model_check_texts(metadata), sync, database_only))
    finally:
        await engine.dispose()


def assert_checks_match_database(
    metadata: MetaData, url: str, database_only: Mapping[tuple[str, str], str] | None = None
) -> None:
    """Fail, naming each table, constraint and both texts, unless the models and the database have the same CHECKs.

    Every model CHECK must be in the database as written, and every database CHECK on the models or in
    ``database_only`` (``(table, constraint)`` to why only a migration has it).

    Call it from a synchronous test: it runs its own event loop.
    """
    found = asyncio.run(_findings(metadata, url, database_only))
    assert not found, "model CHECK constraints differ from the migrated database:\n" + "\n".join(
        finding.describe() for finding in found
    )

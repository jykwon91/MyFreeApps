"""Do the CHECK constraints a model declares match the ones its migrated database has?

Alembic's ``compare_metadata`` compares columns, indexes and foreign keys but not what a CHECK says, so a
value added to (or dropped from) a model's ``CheckConstraint`` with no migration, or a migration that
forgets a value the model allows, passes every other test and fails in production on the first insert.
"""
from __future__ import annotations

import asyncio
from collections.abc import Mapping

from sqlalchemy import CheckConstraint, MetaData, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from platform_shared.testing.check_constraint_text import normalise_check_text
from platform_shared.testing.check_drift_finding import CheckDriftFinding

_DATABASE_CHECKS = text(
    """
    SELECT cls.relname, con.conname, pg_get_constraintdef(con.oid)
    FROM pg_constraint con
    JOIN pg_class cls ON cls.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cls.relnamespace
    WHERE con.contype = 'c' AND ns.nspname = current_schema()
    """
)


def model_check_texts(metadata: MetaData) -> dict[tuple[str, str], str]:
    """``(table, constraint name)`` to the condition, for every named CHECK the models declare."""
    found: dict[tuple[str, str], str] = {}
    for table in metadata.tables.values():
        for constraint in table.constraints:
            if isinstance(constraint, CheckConstraint) and constraint.name:
                found[(table.name, str(constraint.name))] = str(constraint.sqltext)
    return found


def database_check_texts(connection: Connection) -> dict[tuple[str, str], str]:
    """``(table, constraint name)`` to ``pg_get_constraintdef``, for every CHECK in the current schema."""
    return {(table, name): definition for table, name, definition in connection.execute(_DATABASE_CHECKS)}


def find_check_drift(
    model: Mapping[tuple[str, str], str],
    database: Mapping[tuple[str, str], str],
) -> list[CheckDriftFinding]:
    """Every model CHECK the database lacks or words differently.

    A CHECK that only the database has (a migration-only guard such as a trigger-like rule on a JSONB column)
    is not drift: the models make no claim about it.
    """
    findings: list[CheckDriftFinding] = []
    for key in sorted(model):
        database_text = database.get(key)
        if database_text is None or normalise_check_text(model[key]) != normalise_check_text(database_text):
            findings.append(CheckDriftFinding(key[0], key[1], model[key], database_text))
    return findings


async def _database_checks(url: str) -> dict[tuple[str, str], str]:
    engine = create_async_engine(url)
    try:
        async with engine.connect() as connection:
            return await connection.run_sync(database_check_texts)
    finally:
        await engine.dispose()


def assert_checks_match_database(metadata: MetaData, url: str) -> None:
    """Fail, naming each table, constraint and both texts, unless every model CHECK is in the database as written.

    Call it from a synchronous test: it runs its own event loop.
    """
    found = find_check_drift(model_check_texts(metadata), asyncio.run(_database_checks(url)))
    assert not found, "model CHECK constraints differ from the migrated database:\n" + "\n".join(
        finding.describe() for finding in found
    )

"""Compare the models' tables with a migrated database, naming each difference alembic finds.

Alembic doesn't compare a partial index's ``WHERE``, so on Postgres that is compared here too
(``index_predicate_drift``): a changed condition is ``("modify_index_predicate", table, index)``.

An app's ``tests/test_models_match_migrations.py`` calls :func:`assert_models_match_migrations` with its
``db_engine`` (a database at ``head``) and ``Base.metadata``. ``known_drift`` lists a difference that needs a
migration of its own, each with why; the check also fails when an entry stops being a difference, so the list
can't outlive the migration that fixes it.
"""
from __future__ import annotations

from collections.abc import Mapping

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import MetaData
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine

from platform_shared.testing.include_object_hook import IncludeObject
from platform_shared.testing.index_predicate_drift import index_predicate_findings
from platform_shared.testing.model_migration_difference import ModelMigrationDifference, difference_key


def model_migration_report(
    connection: Connection, metadata: MetaData, include_object: IncludeObject | None = None
) -> tuple[list[ModelMigrationDifference], dict[ModelMigrationDifference, str]]:
    """Every difference, and for the ones that have both sides' texts (a partial index's condition) a description."""
    opts = {} if include_object is None else {"include_object": include_object}
    context = MigrationContext.configure(connection, opts=opts)
    findings = index_predicate_findings(connection, metadata, include_object)
    found = [
        difference_key(operation)
        for diff in compare_metadata(context, metadata)
        for operation in (diff if isinstance(diff, list) else [diff])
    ] + [finding.key for finding in findings]
    return found, {finding.key: finding.describe() for finding in findings}


def model_migration_differences(
    connection: Connection, metadata: MetaData, include_object: IncludeObject | None = None
) -> list[ModelMigrationDifference]:
    return model_migration_report(connection, metadata, include_object)[0]


async def assert_models_match_migrations(
    engine: AsyncEngine,
    metadata: MetaData,
    known_drift: Mapping[ModelMigrationDifference, str] | None = None,
    include_object: IncludeObject | None = None,
) -> None:
    allowed = known_drift or {}
    async with engine.connect() as connection:
        found, details = await connection.run_sync(model_migration_report, metadata, include_object)
    unexpected = [difference for difference in found if difference not in allowed]
    explained = "".join(f"\n  {details[difference]}" for difference in sorted(unexpected, key=str) if difference in details)
    assert unexpected == [], f"models and migrations disagree: {sorted(unexpected, key=str)}{explained}"
    resolved = sorted(set(allowed) - set(found), key=str)
    assert resolved == [], f"no longer a difference, drop it from the known drift: {resolved}"

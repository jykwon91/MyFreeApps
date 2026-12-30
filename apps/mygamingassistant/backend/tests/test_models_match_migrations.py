"""The models describe the schema the migrations build: ``alembic check`` finds nothing to add.

Runs against the test database, which CI and local setups migrate with ``alembic upgrade head``.
A model edit with no migration, or a migration the model doesn't mirror, shows up here.

``_KNOWN_DRIFT`` lists a difference that needs a migration of its own, with why. The test also fails when an
entry stops being a difference, so the list can't outlive the migration that fixes it.
"""
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine

import app.models  # noqa: F401 — registers every table on Base.metadata
from app.db.base import Base


_Difference = tuple[str, str | None, str | None]  # (operation, table, column / index / constraint)

_KNOWN_DRIFT: dict[_Difference, str] = {
    ("add_index", "audit_logs", "ix_audit_changed_by_record"): (
        "the shared AuditLog model declares it and every other app's migrations create it "
        "(e.g. apps/myjobhunter/backend/alembic/versions/auditactorix261123_index_audit_logs_by_actor.py); "
        "MGA's migrations never did, so its audit_logs table lacks it until one does"
    ),
}


def _difference(operation: tuple) -> _Difference:
    """``(operation, table, name)``: a column's name, or an index's or constraint's (its columns when unnamed)."""
    kind = operation[0]
    if kind.endswith("_column") or kind.startswith("modify_"):
        column = operation[3]
        return (kind, operation[2], getattr(column, "name", column))
    item = operation[1]
    table = getattr(item, "table", item)
    name = getattr(item, "name", None)
    if kind.endswith(("_index", "_constraint")) and name is None:
        name = "(" + ", ".join(column.name for column in item.columns) + ")"
    return (kind, getattr(table, "name", None), name if table is not item else None)


def _differences(connection: Connection) -> list[_Difference]:
    context = MigrationContext.configure(connection)
    return [
        _difference(operation)
        for diff in compare_metadata(context, Base.metadata)
        for operation in (diff if isinstance(diff, list) else [diff])
    ]


async def test_models_and_migrations_agree(db_engine: AsyncEngine) -> None:
    async with db_engine.connect() as connection:
        found = await connection.run_sync(_differences)
    unexpected = [difference for difference in found if difference not in _KNOWN_DRIFT]
    assert unexpected == [], f"models and migrations disagree: {sorted(unexpected, key=str)}"
    resolved = sorted(set(_KNOWN_DRIFT) - set(found))
    assert resolved == [], f"no longer a difference, drop it from _KNOWN_DRIFT: {resolved}"

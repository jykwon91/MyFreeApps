"""The models describe the schema the migrations build: ``alembic check`` finds nothing to add.

Runs against the test database, which CI and local setups migrate with ``alembic upgrade head``.
A model edit with no migration, or a migration the model doesn't mirror, shows up here.
"""
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.alembic_filters import include_object
from app.db.base import Base

# Drift that exists on purpose until its model change lands: the pgvector index on
# discovered_jobs.embedding is in the migrations but not in the model, and the model file is being
# changed by the open posting-deduplication work. Remove this entry when that lands.
KNOWN_DRIFT = {("remove_index", "ix_discovered_jobs_embedding")}


def _differences(connection: Connection) -> list[tuple[str, str | None]]:
    context = MigrationContext.configure(connection, opts={"include_object": include_object})
    found: list[tuple[str, str | None]] = []
    for diff in compare_metadata(context, Base.metadata):
        for operation in diff if isinstance(diff, list) else [diff]:
            found.append((operation[0], getattr(operation[1], "name", None)))
    return found


async def test_models_and_migrations_agree(db_engine: AsyncEngine) -> None:
    async with db_engine.connect() as connection:
        found = await connection.run_sync(_differences)
    assert set(found) - KNOWN_DRIFT == set(), f"models and migrations disagree: {sorted(set(found) - KNOWN_DRIFT, key=str)}"
    assert KNOWN_DRIFT <= set(found), "a known drift is gone: drop it from KNOWN_DRIFT"

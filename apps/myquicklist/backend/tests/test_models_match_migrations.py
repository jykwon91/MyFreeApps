"""The models describe the schema the migrations build: ``alembic check`` finds nothing to add.

Runs against the test database, which CI and local setups migrate with ``alembic upgrade head``.
A model edit with no migration, or a migration the model doesn't mirror, shows up here.

``_KNOWN_DRIFT`` lists a difference that needs a migration of its own, with why. The test also fails when an
entry stops being a difference, so the list can't outlive the migration that fixes it.
"""
from sqlalchemy.ext.asyncio import AsyncEngine

import app.models  # noqa: F401 — registers every table on Base.metadata
from app.db.base import Base
from platform_shared.testing.model_migration_difference import ModelMigrationDifference
from platform_shared.testing.models_match_migrations import assert_models_match_migrations

_KNOWN_DRIFT: dict[ModelMigrationDifference, str] = {}


async def test_models_and_migrations_agree(db_engine: AsyncEngine) -> None:
    await assert_models_match_migrations(db_engine, Base.metadata, known_drift=_KNOWN_DRIFT)

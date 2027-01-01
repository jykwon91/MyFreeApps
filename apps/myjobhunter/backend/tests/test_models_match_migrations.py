"""The models describe the schema the migrations build: ``alembic check`` finds nothing to add.

Runs against the test database, which CI and local setups migrate with ``alembic upgrade head``.
A model edit with no migration, or a migration the model doesn't mirror, shows up here.
"""
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.alembic_filters import include_object
from app.db.base import Base
from platform_shared.testing.models_match_migrations import assert_models_match_migrations


async def test_models_and_migrations_agree(db_engine: AsyncEngine) -> None:
    await assert_models_match_migrations(db_engine, Base.metadata, include_object=include_object)

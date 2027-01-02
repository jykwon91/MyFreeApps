"""Migration 0013 (recipe.visibility) is frozen and backfills as the release needs.

The upgrade runs on stand-in ``recipe`` / ``review_account`` tables in a scratch schema,
inside a transaction that is rolled back, so it touches nothing the other tests use.
Every recipe that exists becomes public, except the App Review account's; a recipe
created afterwards is private.
"""
from __future__ import annotations

import ast
import importlib.util
import uuid
from collections.abc import AsyncGenerator
from pathlib import Path
from types import ModuleType

import pytest
import pytest_asyncio
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings

_MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0013_add_recipe_visibility.py"
_SCHEMA = "migration_0013_scratch"

_REVIEW_USER = uuid.uuid4()
_OTHER_USER = uuid.uuid4()
_REVIEW_RECIPE = uuid.uuid4()
_EXISTING_RECIPE = uuid.uuid4()
_NEW_RECIPE = uuid.uuid4()


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("migration_0013", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run_upgrade(sync_conn: Connection) -> None:
    migration = _load_migration()
    with Operations.context(MigrationContext.configure(sync_conn)):
        migration.upgrade()


@pytest_asyncio.fixture()
async def engine() -> AsyncGenerator[AsyncEngine, None]:
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture()
async def scratch(engine: AsyncEngine) -> AsyncGenerator[AsyncConnection, None]:
    async with engine.connect() as conn:
        trans = await conn.begin()
        await conn.execute(text(f"CREATE SCHEMA {_SCHEMA}"))
        await conn.execute(text(f"SET LOCAL search_path TO {_SCHEMA}"))
        await conn.execute(text("CREATE TABLE recipe (id uuid PRIMARY KEY, user_id uuid NOT NULL)"))
        await conn.execute(text("CREATE TABLE review_account (user_id uuid PRIMARY KEY)"))
        await conn.execute(text("INSERT INTO review_account (user_id) VALUES (:u)"), {"u": _REVIEW_USER})
        await conn.execute(
            text("INSERT INTO recipe (id, user_id) VALUES (:a, :ua), (:b, :ub)"),
            {"a": _EXISTING_RECIPE, "ua": _OTHER_USER, "b": _REVIEW_RECIPE, "ub": _REVIEW_USER},
        )
        yield conn
        await trans.rollback()


async def _visibility(conn: AsyncConnection, recipe_id: uuid.UUID) -> str:
    row = await conn.execute(text("SELECT visibility FROM recipe WHERE id = :i"), {"i": recipe_id})
    return row.scalar_one()


def test_the_migration_imports_no_app_code() -> None:
    tree = ast.parse(_MIGRATION.read_text(encoding="utf-8"))
    imported: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        if isinstance(node, ast.ImportFrom) and node.module is not None:
            imported.append(node.module)
    assert [name for name in imported if name == "app" or name.startswith("app.")] == []


@pytest.mark.asyncio
async def test_an_existing_recipe_becomes_public(scratch: AsyncConnection) -> None:
    await scratch.run_sync(_run_upgrade)
    assert await _visibility(scratch, _EXISTING_RECIPE) == "public"


@pytest.mark.asyncio
async def test_a_review_account_recipe_becomes_private(scratch: AsyncConnection) -> None:
    await scratch.run_sync(_run_upgrade)
    assert await _visibility(scratch, _REVIEW_RECIPE) == "private"


@pytest.mark.asyncio
async def test_a_recipe_created_after_it_is_private(scratch: AsyncConnection) -> None:
    await scratch.run_sync(_run_upgrade)
    await scratch.execute(
        text("INSERT INTO recipe (id, user_id) VALUES (:i, :u)"), {"i": _NEW_RECIPE, "u": _OTHER_USER},
    )
    assert await _visibility(scratch, _NEW_RECIPE) == "private"

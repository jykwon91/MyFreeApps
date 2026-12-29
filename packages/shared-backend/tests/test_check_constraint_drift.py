"""The comparison of a model's CHECK constraints with a migrated database's, on a real Postgres."""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Iterator

import pytest
from sqlalchemy import CheckConstraint, Column, Integer, MetaData, String, Table, text
from sqlalchemy.ext.asyncio import create_async_engine

from platform_shared.testing.check_constraint_drift import (
    assert_checks_match_database,
    find_check_drift,
    model_check_texts,
)
from platform_shared.testing.migrated_database import migrated_database_url
from tests.postgres_test_url import POSTGRES_URL_ENV


def _metadata(table: str, statuses: str) -> MetaData:
    metadata = MetaData()
    Table(
        table,
        metadata,
        Column("id", Integer, primary_key=True),
        Column("status", String(20)),
        CheckConstraint(f"status IN ({statuses})", name=f"chk_{table}_status"),
    )
    return metadata


def test_model_check_texts_lists_named_checks_only() -> None:
    metadata = MetaData()
    Table(
        "things",
        metadata,
        Column("id", Integer, primary_key=True),
        CheckConstraint("id > 0", name="chk_things_id"),
        CheckConstraint("id < 9"),
    )
    assert model_check_texts(metadata) == {("things", "chk_things_id"): "id > 0"}


def test_find_check_drift_reports_a_missing_and_a_different_constraint() -> None:
    model = {("t", "a"): "x IN ('1','2')", ("t", "b"): "y > 0", ("t", "c"): "z > 0"}
    database = {("t", "a"): "CHECK (((x)::text = ANY ((ARRAY['1'::character varying])::text[])))", ("t", "c"): "CHECK ((z > 0))"}
    found = find_check_drift(model, database)
    assert [(f.table, f.constraint, f.database is None) for f in found] == [("t", "a", False), ("t", "b", True)]


def test_a_check_only_the_database_has_is_not_drift() -> None:
    assert find_check_drift({}, {("t", "guard"): "CHECK ((x > 0))"}) == []


async def _execute(statement: str) -> None:
    engine = create_async_engine(migrated_database_url(POSTGRES_URL_ENV))
    try:
        async with engine.begin() as connection:
            await connection.execute(text(statement))
    finally:
        await engine.dispose()


@pytest.fixture()
def table() -> Iterator[str]:
    """A table whose CHECK is ``status IN ('a','b')`` in the test database, dropped when the test ends."""
    name = f"check_drift_{uuid.uuid4().hex[:12]}"
    asyncio.run(
        _execute(
            f"CREATE TABLE {name} (id integer PRIMARY KEY, status varchar(20), "
            f"CONSTRAINT chk_{name}_status CHECK (status IN ('a','b')))"
        )
    )
    try:
        yield name
    finally:
        asyncio.run(_execute(f"DROP TABLE {name}"))


def test_matching_model_passes(table: str) -> None:
    assert_checks_match_database(_metadata(table, "'b','a'"), migrated_database_url(POSTGRES_URL_ENV))


def test_a_value_the_model_dropped_fails_naming_table_constraint_and_both_texts(table: str) -> None:
    with pytest.raises(AssertionError) as raised:
        assert_checks_match_database(_metadata(table, "'a'"), migrated_database_url(POSTGRES_URL_ENV))
    message = str(raised.value)
    assert f"{table}.chk_{table}_status" in message
    assert "status IN ('a')" in message
    assert "ARRAY['a'::character varying, 'b'::character varying]" in message


def test_a_value_the_database_lacks_fails(table: str) -> None:
    with pytest.raises(AssertionError, match=f"{table}.chk_{table}_status"):
        assert_checks_match_database(_metadata(table, "'a','b','c'"), migrated_database_url(POSTGRES_URL_ENV))


def test_a_model_check_the_database_lacks_fails(table: str) -> None:
    metadata = _metadata(table, "'a','b'")
    Table(table, metadata, extend_existing=True).append_constraint(CheckConstraint("id > 0", name=f"chk_{table}_id"))
    with pytest.raises(AssertionError, match=f"chk_{table}_id.*None"):
        assert_checks_match_database(metadata, migrated_database_url(POSTGRES_URL_ENV))


def test_a_missing_url_fails_in_ci_and_skips_locally(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SOME_UNSET_DATABASE_URL", raising=False)
    monkeypatch.setenv("CI", "true")
    with pytest.raises(pytest.fail.Exception, match="SOME_UNSET_DATABASE_URL"):
        migrated_database_url("SOME_UNSET_DATABASE_URL")
    monkeypatch.delenv("CI")
    with pytest.raises(pytest.skip.Exception, match="SOME_UNSET_DATABASE_URL"):
        migrated_database_url("SOME_UNSET_DATABASE_URL")

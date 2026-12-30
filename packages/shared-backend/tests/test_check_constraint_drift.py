"""The comparison of a model's CHECK constraints with a migrated database's, on a real Postgres."""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Iterator

import pytest
from sqlalchemy import CheckConstraint, Column, Integer, MetaData, Numeric, String, Table
from sqlalchemy.ext.asyncio import create_async_engine

from platform_shared.testing.check_constraint_drift import assert_checks_match_database, model_check_texts
from platform_shared.testing.migrated_database import migrated_database_url
from tests.postgres_test_url import POSTGRES_URL_ENV

# (what the database has, what the model says, whether they are the same CHECK)
_CASES = [
    pytest.param("status IN ('a','b')", "status IN ('b', 'a')", True, id="in-list-order"),
    pytest.param("status IN ('a','b')", "status IN ('a')", False, id="value-dropped"),
    pytest.param("status IN ('a')", "status IN ('a','b')", False, id="value-added"),
    pytest.param("status IN ('a','b')", "status NOT IN ('a','b')", False, id="not-in"),
    pytest.param("status IN ('a','b')", "status IN ('a','B')", False, id="literal-case"),
    pytest.param("a IS NULL OR status IN ('a')", "status IN ('a')", False, id="dropped-is-null-or"),
    pytest.param("status IN ('a') OR a IS NULL", "status IN ('a')", False, id="dropped-trailing-is-null"),
    pytest.param("a > 0 OR (b > 0 AND c > 0)", "(a > 0 OR b > 0) AND c > 0", False, id="and-or-grouping"),
    pytest.param("NOT (a > 0 AND b > 0)", "NOT a > 0 AND b > 0", False, id="not-grouping"),
    pytest.param("a * (b + c) > 0", "a * b + c > 0", False, id="arithmetic-grouping"),
    pytest.param("a > 0 AND b > 0", "b > 0 AND a > 0", False, id="operand-order-is-a-difference"),
    pytest.param("a BETWEEN 1 AND 5", "a >= 1 AND a <= 5", True, id="between"),
    pytest.param("a BETWEEN 1 AND 5", "a >= 1 AND a < 5", False, id="between-vs-less-than"),
    pytest.param("a < b", "a <= b", False, id="less-than-vs-less-or-equal"),
    pytest.param("amount >= 0", "amount > 0", False, id="comparison"),
    pytest.param("amount >= 0", "amount >= (0)::numeric", True, id="cast-spelt-out"),
    pytest.param("amount <= 10.50::numeric(12,2)", "amount <= 10.50::numeric(10,2)", False, id="cast-precision"),
    pytest.param("status <> 'a (b) AND c'", "status <> 'a (b) AND c'", True, id="literal-with-parens-and-and"),
    pytest.param("status <> 'a (b) AND c'", "status <> 'a (b) OR c'", False, id="literal-with-parens-differs"),
    pytest.param("a > 0", "a != 0", False, id="different-comparison"),
    pytest.param("a % 2 = 0", "a % 2 = 0", True, id="modulo-percent-sign"),
    pytest.param("status LIKE '%@%'", "status LIKE '%@%'", True, id="like-percent-signs"),
    pytest.param("a % 2 = 0", "a % 3 = 0", False, id="modulo-differs"),
    pytest.param("ARRAY[status::text, 'x'] = ARRAY['a','b']", "ARRAY[status::text, 'x'] = ARRAY['b','a']", False, id="array-value-order"),
    pytest.param("(ARRAY[a, 0])[1] > 0", "(ARRAY[0, a])[1] > 0", False, id="array-element-order"),
    pytest.param(
        "status = ANY (ARRAY[greatest(a, 1)::text, least(b, 2)::text])",
        "status = ANY (ARRAY[greatest(a, 2)::text, least(b, 1)::text])",
        False,
        id="array-of-function-calls",
    ),
    pytest.param(
        "status = ANY (ARRAY[greatest(a, 1)::text, least(b, 2)::text])",
        "status = ANY (ARRAY[least(b, 2)::text, greatest(a, 1)::text])",
        True,
        id="any-array-of-function-calls-order",
    ),
]


async def _execute(statement: str) -> None:
    engine = create_async_engine(migrated_database_url(POSTGRES_URL_ENV))
    try:
        async with engine.begin() as connection:
            await connection.exec_driver_sql(statement)
    finally:
        await engine.dispose()


def _metadata(table: str, condition: str, name: str = "probe_check") -> MetaData:
    metadata = MetaData()
    Table(
        table,
        metadata,
        Column("id", Integer, primary_key=True),
        Column("a", Integer),
        Column("b", Integer),
        Column("c", Integer),
        Column("status", String(20)),
        Column("amount", Numeric(12, 2)),
        CheckConstraint(condition, name=name),
    )
    return metadata


@pytest.fixture()
def make_table() -> Iterator[object]:
    """Create tables whose CHECK is a given condition in the test database; drop them when the test ends."""
    created: list[str] = []

    def make(condition: str) -> str:
        name = f"check_drift_{uuid.uuid4().hex[:12]}"
        asyncio.run(
            _execute(
                f"CREATE TABLE {name} (id integer PRIMARY KEY, a integer, b integer, c integer, "
                f"status varchar(20), amount numeric(12,2), CONSTRAINT probe_check CHECK ({condition}))"
            )
        )
        created.append(name)
        return name

    try:
        yield make
    finally:
        for name in created:
            asyncio.run(_execute(f"DROP TABLE {name}"))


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


def test_model_check_texts_renders_percent_signs_as_written() -> None:
    metadata = MetaData()
    Table("things", metadata, Column("id", Integer, primary_key=True), CheckConstraint("id % 2 = 0", name="chk_even"))
    assert model_check_texts(metadata) == {("things", "chk_even"): "id % 2 = 0"}


@pytest.mark.parametrize(("database", "model", "same"), _CASES)
def test_each_difference_is_found_and_each_respelling_is_not(make_table, database: str, model: str, same: bool) -> None:
    table = make_table(database)
    url = migrated_database_url(POSTGRES_URL_ENV)
    if same:
        assert_checks_match_database(_metadata(table, model), url)
        return
    with pytest.raises(AssertionError) as raised:
        assert_checks_match_database(_metadata(table, model), url)
    message = str(raised.value)
    assert f"{table}.probe_check" in message
    assert "migrated database has" in message


def test_an_expression_check_is_compared_like_a_text_one(make_table) -> None:
    table = make_table("status IN ('a','b') AND a > 5")
    metadata = MetaData()
    columns = Table(table, metadata, Column("id", Integer, primary_key=True), Column("a", Integer), Column("status", String(20)))
    columns.append_constraint(CheckConstraint(columns.c.status.in_(["a", "b"]) & (columns.c.a > 5), name="probe_check"))
    assert_checks_match_database(metadata, migrated_database_url(POSTGRES_URL_ENV))
    other = MetaData()
    changed = Table(table, other, Column("id", Integer, primary_key=True), Column("a", Integer), Column("status", String(20)))
    changed.append_constraint(CheckConstraint(changed.c.status.in_(["a", "b"]) & (changed.c.a > 6), name="probe_check"))
    with pytest.raises(AssertionError, match=f"{table}.probe_check"):
        assert_checks_match_database(other, migrated_database_url(POSTGRES_URL_ENV))


def test_a_constraint_in_another_schema_does_not_stand_in_for_the_default_schemas(make_table) -> None:
    table = make_table("a > 0")
    schema = f"other_{uuid.uuid4().hex[:12]}"
    asyncio.run(_execute(f"CREATE SCHEMA {schema}"))
    try:
        asyncio.run(_execute(f"CREATE TABLE {schema}.{table} (id integer PRIMARY KEY, a integer, CONSTRAINT probe_check CHECK (a < 0))"))
        assert_checks_match_database(_metadata(table, "a > 0"), migrated_database_url(POSTGRES_URL_ENV))
        with pytest.raises(AssertionError, match=f"{table}.probe_check"):
            assert_checks_match_database(_metadata(table, "a < 0"), migrated_database_url(POSTGRES_URL_ENV))
    finally:
        asyncio.run(_execute(f"DROP SCHEMA {schema} CASCADE"))


def test_a_schema_qualified_model_table_is_refused_not_reported_missing() -> None:
    metadata = MetaData()
    Table("things", metadata, Column("id", Integer, primary_key=True), CheckConstraint("id > 0", name="chk"), schema="other")
    with pytest.raises(ValueError, match="other.things.*schema-qualified"):
        model_check_texts(metadata)


def test_the_message_names_table_constraint_and_both_texts(make_table) -> None:
    table = make_table("status IN ('a','b')")
    with pytest.raises(AssertionError) as raised:
        assert_checks_match_database(_metadata(table, "status IN ('a')"), migrated_database_url(POSTGRES_URL_ENV))
    message = str(raised.value)
    assert f"{table}.probe_check" in message
    assert "'a'" in message
    assert "ARRAY['a'::character varying, 'b'::character varying]" in message


def test_a_model_check_the_database_lacks_fails(make_table) -> None:
    table = make_table("a > 0")
    with pytest.raises(AssertionError, match=r"other_check.*None"):
        assert_checks_match_database(_metadata(table, "a > 0", name="other_check"), migrated_database_url(POSTGRES_URL_ENV))


def test_a_column_the_table_lacks_is_a_finding_not_a_crash(make_table) -> None:
    table = make_table("a > 0")
    with pytest.raises(AssertionError, match=f"{table}.probe_check"):
        assert_checks_match_database(_metadata(table, "no_such_column > 0"), migrated_database_url(POSTGRES_URL_ENV))


def _table_without_checks(table: str) -> MetaData:
    metadata = MetaData()
    Table(table, metadata, Column("id", Integer, primary_key=True), Column("a", Integer))
    return metadata


def test_a_check_only_the_database_has_fails_and_is_named(make_table) -> None:
    table = make_table("a > 0")
    with pytest.raises(AssertionError) as raised:
        assert_checks_match_database(_table_without_checks(table), migrated_database_url(POSTGRES_URL_ENV))
    message = str(raised.value)
    assert f"{table}.probe_check" in message
    assert "CHECK ((a > 0))" in message
    assert "the models declare no such CHECK" in message


def test_a_database_only_check_with_a_reason_passes(make_table) -> None:
    table = make_table("a > 0")
    assert_checks_match_database(
        _table_without_checks(table),
        migrated_database_url(POSTGRES_URL_ENV),
        database_only={(table, "probe_check"): "added NOT VALID by a migration"},
    )


@pytest.mark.parametrize("reason", ["", "   "])
def test_a_database_only_entry_without_a_reason_is_refused(make_table, reason: str) -> None:
    table = make_table("a > 0")
    with pytest.raises(ValueError, match=rf"need a reason.*{table}"):
        assert_checks_match_database(
            _table_without_checks(table),
            migrated_database_url(POSTGRES_URL_ENV),
            database_only={(table, "probe_check"): reason},
        )


def test_a_database_only_entry_the_database_no_longer_has_fails(make_table) -> None:
    table = make_table("a > 0")
    with pytest.raises(AssertionError, match=rf"{table}\.gone_check: listed as database-only, but the database no longer has it"):
        assert_checks_match_database(
            _table_without_checks(table),
            migrated_database_url(POSTGRES_URL_ENV),
            database_only={(table, "probe_check"): "why", (table, "gone_check"): "why"},
        )


def test_a_database_only_entry_a_model_now_declares_fails(make_table) -> None:
    table = make_table("a > 0")
    with pytest.raises(AssertionError, match=rf"{table}\.probe_check: listed as database-only, but the models now declare it"):
        assert_checks_match_database(
            _metadata(table, "a > 0"),
            migrated_database_url(POSTGRES_URL_ENV),
            database_only={(table, "probe_check"): "why"},
        )


def test_a_missing_url_fails_in_ci_and_skips_locally(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SOME_UNSET_DATABASE_URL", raising=False)
    monkeypatch.setenv("CI", "true")
    with pytest.raises(pytest.fail.Exception, match="SOME_UNSET_DATABASE_URL"):
        migrated_database_url("SOME_UNSET_DATABASE_URL")
    for local in ("false", "", "0"):
        monkeypatch.setenv("CI", local)
        with pytest.raises(pytest.skip.Exception, match="SOME_UNSET_DATABASE_URL"):
            migrated_database_url("SOME_UNSET_DATABASE_URL")

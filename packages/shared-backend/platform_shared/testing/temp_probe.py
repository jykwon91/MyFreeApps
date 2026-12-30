"""A throwaway TEMP copy of a model's table, for asking Postgres how it reads a condition.

``index_predicate_drift`` and ``check_constraint_drift`` both deparse a model's condition by putting it on a
``LIKE`` copy of the table inside a savepoint that is rolled back. The copy is named after the real table, so a
condition that qualifies its columns (``t.status``) parses, and everything it does is undone with the savepoint:

- ``search_path`` is set to ``pg_catalog``, then the connection's own schemas, then ``pg_temp``, for the
  savepoint. By default ``pg_temp`` is searched first for types, and the copy's row type is named like the
  table, so a table called ``text`` would shadow the built-in in ``status::text``. ``LIKE`` also finds the
  real table, not a TEMP table of the same name the caller already has.
- A relation of that name already in ``pg_temp`` is renamed aside (to a name nothing else uses) so the copy
  can take its name; the rollback gives it back.
- A condition written ``<schema>.<table>.<column>`` (a hand-written ``text()``) is read as ``<table>.<column>``:
  the copy lives in ``pg_temp``, and Postgres only accepts a qualified column when the schema is the table's.
  String literals are left as written.
"""
from __future__ import annotations

import re
from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import text
from sqlalchemy.engine import Connection

_DISPLACED = "__probe_displaced_relation"
_SEARCH_PATH = text(
    "SELECT set_config('search_path', concat_ws(', ', 'pg_catalog', "
    "(SELECT string_agg(quote_ident(schema_name), ', ') FROM unnest(current_schemas(false)) AS schema_name), 'pg_temp'), true)"
)
_CURRENT_SCHEMA = text("SELECT current_schema()")
_TEMP_RELATION_EXISTS = text("SELECT EXISTS (SELECT 1 FROM pg_class WHERE relname = :name AND relnamespace = pg_my_temp_schema())")


def quoted(identifier: str) -> str:
    return '"' + identifier.replace('"', '""') + '"'


def temp_copy_name(table: str) -> str:
    """The copy's schema-qualified name: with ``pg_temp`` last in the search path, a bare one finds the real table."""
    return f"pg_temp.{quoted(table)}"


def _identifier(name: str) -> str:
    """``name`` as Postgres reads it written either way: exactly when quoted, in any case when not."""
    return rf'(?:"{re.escape(name)}"|(?i:{re.escape(name)}))'


_LITERALS_AND_QUOTED_IDENTIFIERS = (
    r"(?<![\w$])[eE]'(?:[^'\\]|\\.|'')*'"  # an escape string (not the end of a word: ESCAPE'\')
    r"|'(?:[^']|'')*'"
    r"|(?<![\w$])\$(?P<tag>(?:[A-Za-z_]\w*)?)\$.*?\$(?P=tag)\$"  # dollar-quoted
    r'|"(?:[^"]|"")*"'
)


def without_schema_qualifier(condition: str, schema: str, table: str) -> str:
    """``condition`` with ``<schema>.`` removed wherever it qualifies ``<table>``'s columns.

    String literals (``'..'``, ``E'..'``, ``$$..$$``) are skipped whole, so a value that happens to read
    ``<schema>.<table>.`` is neither changed nor lets two different values compare equal.
    """
    qualifier = rf'(?P<qualifier>(?<![\w$."]){_identifier(schema)}\s*\.\s*(?={_identifier(table)}\s*\.))'
    pattern = re.compile(f"{qualifier}|{_LITERALS_AND_QUOTED_IDENTIFIERS}", re.DOTALL)
    return pattern.sub(lambda found: "" if found.group("qualifier") is not None else found.group(0), condition)


@contextmanager
def temp_copy_of(connection: Connection, table: str, condition: str) -> Iterator[str]:
    """Inside a savepoint, a TEMP copy of ``table`` named like it; yields ``condition`` as that copy can parse it.

    The savepoint is rolled back on exit, so the copy, the search path and a renamed relation all revert.
    A ``DBAPIError`` a statement on the copy raises propagates after the rollback.
    """
    name = quoted(table)
    savepoint = connection.begin_nested()
    try:
        schema = connection.execute(_CURRENT_SCHEMA).scalar_one()  # before pg_catalog heads the path
        connection.execute(_SEARCH_PATH)
        if connection.execute(_TEMP_RELATION_EXISTS, {"name": table}).scalar_one():
            connection.exec_driver_sql(f"ALTER TABLE {temp_copy_name(table)} RENAME TO {_DISPLACED}")
        connection.exec_driver_sql(f"CREATE TEMP TABLE {name} (LIKE {name})")
        yield without_schema_qualifier(condition, schema, table)
    finally:
        savepoint.rollback()

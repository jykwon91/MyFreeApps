"""The UTC calendar day of a timestamp column, the same on every database.

``func.date(col)`` on Postgres reads the session's time zone, while Python's ``.date()`` on the
stored UTC value does not: the same lease would end on different days. This pins the SQL to UTC.
"""
from sqlalchemy import Date
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.sql.expression import FunctionElement


class utc_date(FunctionElement):  # noqa: N801 - reads as a SQL function
    type = Date()
    name = "utc_date"
    inherit_cache = True


@compiles(utc_date, "postgresql")
def _pg_utc_date(element, compiler, **kw):  # type: ignore[no-untyped-def]
    return f"({compiler.process(element.clauses, **kw)} AT TIME ZONE 'UTC')::date"


@compiles(utc_date, "sqlite")
def _sqlite_utc_date(element, compiler, **kw):  # type: ignore[no-untyped-def]
    return f"date({compiler.process(element.clauses, **kw)})"

"""A model's SQL expression as text a throwaway probe table can parse."""
from __future__ import annotations

from sqlalchemy import Column, column
from sqlalchemy.dialects.postgresql import asyncpg
from sqlalchemy.sql import coercions, roles
from sqlalchemy.sql.visitors import replacement_traverse


def inlined_unqualified_sql(expression: object) -> str:
    """``expression`` (a clause, or the text a ``postgresql_where`` or ``CheckConstraint`` was given) as SQL:
    columns unqualified (the probe table has no other name) and values inlined."""
    clause = coercions.expect(roles.DDLExpressionRole, expression)
    unqualified = replacement_traverse(
        clause, {}, lambda element: column(element.name) if isinstance(element, Column) else None
    )
    return str(unqualified.compile(dialect=asyncpg.dialect(), compile_kwargs={"literal_binds": True}))

"""Build the SQL of a ``CheckConstraint`` that holds a column to an enum's values."""
from enum import StrEnum


def in_values_sql(column: str, values: type[StrEnum], *, nullable: bool = False) -> str:
    """``column IN ('a', 'b')``, or ``column IS NULL OR column IN (...)`` when ``nullable``."""
    listed = ", ".join(f"'{member.value}'" for member in values)
    clause = f"{column} IN ({listed})"
    if nullable:
        return f"{column} IS NULL OR {clause}"
    return clause


def length_between_sql(column: str, maximum: int) -> str:
    """``char_length(column) BETWEEN 1 AND maximum``."""
    return f"char_length({column}) BETWEEN 1 AND {maximum}"

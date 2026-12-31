"""The SQL text ``in_values_sql`` and ``length_between_sql`` hand to a ``CheckConstraint``."""
from enum import StrEnum

from platform_shared.core.sql_check import in_values_sql, length_between_sql


class _Reaction(StrEnum):
    LOVED = "loved"
    FINE = "fine"


def test_in_values_lists_every_member_in_declaration_order() -> None:
    assert in_values_sql("reaction", _Reaction) == "reaction IN ('loved', 'fine')"


def test_nullable_in_values_also_admits_null() -> None:
    assert in_values_sql("reaction", _Reaction, nullable=True) == (
        "reaction IS NULL OR reaction IN ('loved', 'fine')"
    )


def test_length_between_bounds_the_character_count() -> None:
    assert length_between_sql("name", 80) == "char_length(name) BETWEEN 1 AND 80"

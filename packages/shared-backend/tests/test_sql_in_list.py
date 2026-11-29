"""``sql_in_list``: enum values as the ``IN`` list of a ``CheckConstraint``."""
from __future__ import annotations

from platform_shared.core.sql_in_list import sql_in_list


def test_values_are_quoted_and_joined() -> None:
    assert sql_in_list(("ios", "android", "web")) == "('ios', 'android', 'web')"


def test_one_value() -> None:
    assert sql_in_list(("only",)) == "('only')"

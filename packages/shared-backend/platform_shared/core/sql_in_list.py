"""Render a tuple of enum values as a SQL ``IN`` list, for a ``CheckConstraint``."""
from __future__ import annotations


def sql_in_list(values: tuple[str, ...]) -> str:
    """``('a', 'b')``. For values from the code's own constants only: nothing is escaped."""
    return "(" + ", ".join(f"'{value}'" for value in values) + ")"


__all__ = ["sql_in_list"]

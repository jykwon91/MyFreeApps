"""Two ways a CHECK's definition can be spelled differently while meaning the same.

Postgres stores a CHECK in its own deparsed form (``pg_get_constraintdef``), so a model's condition is first
deparsed by Postgres too (see ``check_constraint_drift``); what is left to make equal is the ``NOT VALID``
suffix a migration may add, and the order of the values in an ``IN`` / ``NOT IN`` list, which Postgres
writes ``= ANY (ARRAY[...])`` / ``<> ALL (ARRAY[...])``. Any other ``ARRAY[...]`` keeps its order (it is a
value), and nothing else is rewritten, so a different grouping, comparison, cast or literal stays a difference.
"""
from __future__ import annotations

from typing import Final

_ARRAY_OPEN: Final = "ARRAY["
_LIST_OPERATORS: Final = ("= ANY", "<> ALL")


def canonical_definition(definition: str) -> str:
    """``definition`` without ``NOT VALID`` and with the values of every ``= ANY (ARRAY[...])`` / ``<> ALL (...)`` sorted."""
    remaining = definition.removesuffix(" NOT VALID")
    out: list[str] = []
    while (start := _find_array(remaining)) >= 0:
        body_start = start + len(_ARRAY_OPEN)
        end = _closing_bracket(remaining, body_start)
        if end < 0 or not _is_value_list(remaining[:start]):
            out.append(remaining[:body_start])
            remaining = remaining[body_start:]
            continue
        items = sorted(item.strip() for item in _split_items(remaining[body_start:end]))
        out.append(remaining[:body_start] + ", ".join(items) + "]")
        remaining = remaining[end + 1 :]
    return "".join(out) + remaining


def _is_value_list(before: str) -> bool:
    """True when the array directly follows ``= ANY (`` or ``<> ALL (`` (more opening parentheses may sit between)."""
    return before.rstrip("( ").endswith(_LIST_OPERATORS)


def _find_array(text: str) -> int:
    """Index of the first ``ARRAY[`` that is not inside a string literal, else -1."""
    quoted = False
    for index, char in enumerate(text):
        if char == "'":
            quoted = not quoted
        elif not quoted and text.startswith(_ARRAY_OPEN, index):
            return index
    return -1


def _closing_bracket(text: str, start: int) -> int:
    """Index of the ``]`` that closes an array whose body starts at ``start``, skipping string literals."""
    quoted = False
    for index in range(start, len(text)):
        char = text[index]
        if char == "'":
            quoted = not quoted
        elif char == "]" and not quoted:
            return index
    return -1


def _split_items(body: str) -> list[str]:
    """The comma-separated items of an array body; a comma inside a string literal or parentheses doesn't split."""
    items: list[str] = []
    quoted = False
    depth = 0
    current: list[str] = []
    for char in body:
        if char == "'":
            quoted = not quoted
        elif not quoted and char == "(":
            depth += 1
        elif not quoted and char == ")":
            depth -= 1
        if char == "," and not quoted and depth == 0:
            items.append("".join(current))
            current = []
        else:
            current.append(char)
    items.append("".join(current))
    return items

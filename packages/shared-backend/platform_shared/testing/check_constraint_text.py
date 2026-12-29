"""Two ways a CHECK's definition can be spelled differently while meaning the same.

Postgres stores a CHECK in its own deparsed form (``pg_get_constraintdef``), so a model's condition is first
deparsed by Postgres too (see ``check_constraint_drift``); what is left to make equal is the ``NOT VALID``
suffix a migration may add, and the order of the values in an ``ARRAY[...]`` list (``IN ('a', 'b')``).
Nothing else is rewritten, so a different grouping, comparison, cast or literal stays a difference.
"""
from __future__ import annotations

import re
from typing import Final

_ARRAY: Final = re.compile(r"ARRAY\[((?:'(?:[^']|'')*'(?:::[a-z ]+)?|[^\]'])*)\]")
_ITEM: Final = re.compile(r"'(?:[^']|'')*'(?:::[a-z ]+)?|[^,]+")


def canonical_definition(definition: str) -> str:
    """``definition`` without ``NOT VALID`` and with the items of every ``ARRAY[...]`` sorted."""
    return _ARRAY.sub(
        lambda match: "ARRAY[" + ", ".join(sorted(item.strip() for item in _ITEM.findall(match.group(1)))) + "]",
        definition.removesuffix(" NOT VALID"),
    )

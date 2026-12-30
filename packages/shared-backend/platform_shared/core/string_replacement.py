"""Rewrite every string, and every dict key, of a JSON-shaped Sentry payload."""

from __future__ import annotations

from collections.abc import Callable


def map_strings(value: object, rewrite: Callable[[str], str]) -> object:
    """``value`` with ``rewrite`` applied to every string and every dict key.

    Dicts and lists are edited in place and returned; any other object is kept as it is.
    """
    if isinstance(value, str):
        return rewrite(value)
    if isinstance(value, dict):
        items = [(rewrite(key) if isinstance(key, str) else key, map_strings(item, rewrite)) for key, item in value.items()]
        value.clear()
        value.update(items)
    elif isinstance(value, list):
        for index, item in enumerate(value):
            value[index] = map_strings(item, rewrite)
    return value

"""Replace text in every string of a JSON-shaped Sentry payload."""

from __future__ import annotations

from collections.abc import Mapping


def replace_in_strings(value: object, replacements: Mapping[str, str]) -> object:
    """``value`` with each key of ``replacements`` replaced by its value in every string.

    Dicts and lists are edited in place and returned; any other object is kept as it is.
    Keys are tried in the order given, so list a longer spelling before one inside it.
    """
    if isinstance(value, str):
        for needle, replacement in replacements.items():
            value = value.replace(needle, replacement)
        return value
    if isinstance(value, dict):
        for key, item in value.items():
            value[key] = replace_in_strings(item, replacements)
    elif isinstance(value, list):
        for index, item in enumerate(value):
            value[index] = replace_in_strings(item, replacements)
    return value

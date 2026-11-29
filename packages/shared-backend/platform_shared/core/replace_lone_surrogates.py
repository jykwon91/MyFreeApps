"""Make text encodable as UTF-8 by replacing the lone surrogates JSON lets through."""
from __future__ import annotations

_UTF8 = "utf-8"


def replace_lone_surrogates(text: str) -> str:
    """``text`` with each lone surrogate (``"\\ud800"``, valid in JSON, not in UTF-8) replaced by ``?``.

    A JavaScript string cut in the middle of an emoji ends in one, and
    ``JSON.stringify`` sends it as an escape.
    """
    return text.encode(_UTF8, errors="replace").decode(_UTF8)


def replace_lone_surrogates_in(value: object) -> object:
    """``value`` with ``replace_lone_surrogates`` applied to every string in it, keys included (parsed JSON, validation errors)."""
    if isinstance(value, str):
        return replace_lone_surrogates(value)
    if isinstance(value, dict):
        return {replace_lone_surrogates_in(key): replace_lone_surrogates_in(item) for key, item in value.items()}
    if isinstance(value, list):
        return [replace_lone_surrogates_in(item) for item in value]
    if isinstance(value, tuple):
        return tuple(replace_lone_surrogates_in(item) for item in value)
    return value


__all__ = ["replace_lone_surrogates", "replace_lone_surrogates_in"]

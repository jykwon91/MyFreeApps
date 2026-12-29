"""One spelling for a CHECK constraint's condition, whoever wrote it.

Postgres rewrites a CHECK when it stores it: ``status IN ('a', 'b')`` comes back as
``(status)::text = ANY ((ARRAY['a'::character varying, 'b'::character varying])::text[])``, with a cast
on every column and literal and a parenthesis around every comparison. ``normalise_check_text`` reduces
the text a model declares and the text ``pg_get_constraintdef`` returns to the same string, so a
difference left between them is a real one: a different value list, column or comparison.

Lists are compared as sets (order is ignored); string literals keep their case. Parentheses are
dropped, so two conditions that differ only in how ``AND`` and ``OR`` group are not told apart.
"""
from __future__ import annotations

import re
from typing import Final

_LITERAL: Final = re.compile(r"'(?:[^']|'')*'")
_PLACEHOLDER: Final = "\x00{}\x00"
_PLACEHOLDER_PATTERN: Final = re.compile(r"\x00(\d+)\x00")
_CAST: Final = re.compile(
    r"::\s*(?:character varying|double precision|timestamp with(?:out)? time zone|time with(?:out)? time zone"
    r"|[a-z_][a-z0-9_]*)(?:\(\d+(?:,\s*\d+)?\))?(?:\[\])?"
)
_SQL_CAST: Final = re.compile(r"\bcast\((.*?) as [a-z_][a-z0-9_ ]*(?:\(\d+(?:,\s*\d+)?\))?\)")
_OPERAND: Final = r"[a-z_][a-z0-9_.]*(?:\([^()]*\))?"
_BETWEEN: Final = re.compile(rf"({_OPERAND})\s*between\s*(\S+)\s+and\s+(\S+)")
_ANY_ARRAY_WRAPPED: Final = re.compile(r"=any\(\(array\[(.*?)\]\)\)")
_ANY_ARRAY: Final = re.compile(r"=any\(array\[(.*?)\]\)")
_NONE_ARRAY_WRAPPED: Final = re.compile(r"<>all\(\(array\[(.*?)\]\)\)")
_NONE_ARRAY: Final = re.compile(r"<>all\(array\[(.*?)\]\)")
_IN_LIST: Final = re.compile(r"\b(not )?in\(((?:[^()]|\([^()]*\))*)\)")
_CHECK_PREFIX: Final = re.compile(r"^\s*check\s*(?=\()", re.IGNORECASE)
_NOT_VALID: Final = re.compile(r"\s+not valid\s*$", re.IGNORECASE)
_TRIM_BOTH: Final = re.compile(r"\btrim\(both from ")
_SPACE_AROUND: Final = re.compile(r"\s*([(),\[\]=<>!+\-*/%|])\s*")
_SPACE_AROUND_OPERATOR: Final = re.compile(r"\s*([,=<>+\-*/%|])\s*")


def normalise_check_text(text: str) -> str:
    """The condition of a CHECK, in one canonical spelling (see the module docstring)."""
    literals: list[str] = []

    def hide(match: re.Match[str]) -> str:
        literals.append(match.group(0))
        return _PLACEHOLDER.format(len(literals) - 1)

    skeleton = _LITERAL.sub(hide, _NOT_VALID.sub("", _CHECK_PREFIX.sub("", text, count=1)))
    skeleton = skeleton.lower().replace('"', "")
    skeleton = _TRIM_BOTH.sub("trim(", skeleton)
    skeleton = _CAST.sub("", skeleton)
    skeleton = _SQL_CAST.sub(r"\1", skeleton)
    skeleton = _BETWEEN.sub(r"\1 >= \2 and \1 <= \3", skeleton)
    skeleton = _SPACE_AROUND.sub(r"\1", re.sub(r"\s+", " ", skeleton)).strip()
    skeleton = skeleton.replace("!=", "<>")
    skeleton = _ANY_ARRAY_WRAPPED.sub(r" in(\1)", skeleton)
    skeleton = _ANY_ARRAY.sub(r" in(\1)", skeleton)
    skeleton = _NONE_ARRAY_WRAPPED.sub(r" not in(\1)", skeleton)
    skeleton = _NONE_ARRAY.sub(r" not in(\1)", skeleton)
    skeleton = _IN_LIST.sub(lambda m: _sorted_list(m.group(2), bool(m.group(1)), literals), skeleton)
    skeleton = skeleton.replace("(", " ").replace(")", " ").replace("]", "] ")
    skeleton = _SPACE_AROUND_OPERATOR.sub(r"\1", re.sub(r"\s+", " ", skeleton)).strip()
    return _PLACEHOLDER_PATTERN.sub(lambda m: literals[int(m.group(1))], skeleton)


def _sorted_list(content: str, negated: bool, literals: list[str]) -> str:
    items = [item.strip("()") for item in content.split(",")]
    items.sort(key=lambda item: _PLACEHOLDER_PATTERN.sub(lambda m: literals[int(m.group(1))], item))
    if len(items) == 1:
        return (f"<>{items[0]} " if negated else f"={items[0]} ")
    return ("not " if negated else "") + "in[" + ",".join(items) + "] "

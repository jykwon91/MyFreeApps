"""Secrets are compared as bytes: ``hmac.compare_digest`` raises on text that isn't ASCII.

A caller controls one side of these comparisons, so a stray accent in a signature or a
token would answer with a server error instead of a refusal.
"""
from __future__ import annotations

import ast
from pathlib import Path
from typing import Final

import pytest

from platform_shared.core.constant_time import constant_time_equals

_REPO_ROOT: Final = Path(__file__).resolve().parents[3]
_SOURCES: Final = (
    _REPO_ROOT / "packages" / "shared-backend" / "platform_shared",
    *sorted((_REPO_ROOT / "apps").glob("*/backend/app")),
)
# Methods that return bytes.
_BYTES_METHODS: Final = {"encode", "digest"}


def _is_bytes(argument: ast.expr) -> bool:
    return (
        isinstance(argument, ast.Call)
        and isinstance(argument.func, ast.Attribute)
        and argument.func.attr in _BYTES_METHODS
    )


def _text_comparisons(source: str) -> list[int]:
    """The lines that hand ``compare_digest`` something not visibly bytes."""
    return [
        node.lineno
        for node in ast.walk(ast.parse(source))
        if isinstance(node, ast.Call)
        and getattr(node.func, "attr", getattr(node.func, "id", None)) == "compare_digest"
        and not all(_is_bytes(argument) for argument in node.args)
    ]


def test_every_backend_compares_secrets_as_bytes() -> None:
    offending = [
        f"{path.relative_to(_REPO_ROOT)}:{line}"
        for root in _SOURCES
        for path in sorted(root.rglob("*.py"))
        for line in _text_comparisons(path.read_text(encoding="utf-8"))
    ]

    assert offending == [], "use platform_shared.core.constant_time.constant_time_equals"


def test_the_scan_sees_a_text_comparison() -> None:
    assert _text_comparisons("hmac.compare_digest(a, b)") == [1]
    assert _text_comparisons("compare_digest(a.encode(), b)") == [1]
    assert _text_comparisons("hmac.compare_digest(a.encode(), b.encode())") == []


@pytest.mark.parametrize("provided", ["secret", "s\u00e9cret", "\ud800", ""])
def test_equal_only_to_itself(provided: str) -> None:
    assert constant_time_equals(provided, provided)
    assert not constant_time_equals(provided, "another")

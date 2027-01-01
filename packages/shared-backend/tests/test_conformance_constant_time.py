"""Only ``constant_time_equals`` calls ``hmac.compare_digest``, which raises on text that isn't ASCII.

A caller controls one side of these comparisons, so a stray accent in a signature or a
token would answer with a server error instead of a refusal. Encoding at the call isn't
enough: a plain ``.encode()`` raises on the half characters JSON lets through.
"""
from __future__ import annotations

import ast
from pathlib import Path
from typing import Final

import pytest

from platform_shared.core.constant_time import constant_time_equals

_REPO_ROOT: Final = Path(__file__).resolve().parents[3]
_SHARED: Final = _REPO_ROOT / "packages" / "shared-backend" / "platform_shared"
_HELPER: Final = _SHARED / "core" / "constant_time.py"
_SOURCES: Final = (
    _SHARED,
    *sorted((_REPO_ROOT / "apps").glob("*/backend/app")),
)


def _direct_comparisons(source: str) -> list[int]:
    """The lines that call ``compare_digest``."""
    return [
        node.lineno
        for node in ast.walk(ast.parse(source))
        if isinstance(node, ast.Call)
        and getattr(node.func, "attr", getattr(node.func, "id", None)) == "compare_digest"
    ]


def test_every_backend_compares_secrets_with_the_helper() -> None:
    offending = [
        f"{path.relative_to(_REPO_ROOT)}:{line}"
        for root in _SOURCES
        for path in sorted(root.rglob("*.py"))
        if path != _HELPER
        for line in _direct_comparisons(path.read_text(encoding="utf-8"))
    ]

    assert offending == [], "use platform_shared.core.constant_time.constant_time_equals"


def test_the_scan_sees_a_direct_comparison() -> None:
    assert _direct_comparisons("hmac.compare_digest(a, b)") == [1]
    assert _direct_comparisons("compare_digest(a.encode(), b.encode())") == [1]
    assert _direct_comparisons("constant_time_equals(a, b)") == []


@pytest.mark.parametrize("provided", ["secret", "s\u00e9cret", "\ud800", ""])
def test_equal_only_to_itself(provided: str) -> None:
    assert constant_time_equals(provided, provided)
    assert not constant_time_equals(provided, "another")

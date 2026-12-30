"""Conformance: every backend checks that its secret-in-the-path routes are scrubbed from Sentry.

The check needs the app's own routes, so it runs in each app's suite
(``tests/test_sentry_secret_paths.py``); this suite reads that file. The scrub is
generic (see ``platform_shared.core.sentry_path_scrubbing``), so a new route needs
nothing listed, and the app's test fails when the scrub is off or can't read a route.
"""
from __future__ import annotations

import ast

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND

_HELPER = "secret_path_route_problems"
_MODULE = "platform_shared.testing.secret_path_routes"


def _asserts_no_problems(source: str) -> bool:
    tree = ast.parse(source)
    imported = any(
        isinstance(node, ast.ImportFrom) and node.module == _MODULE and any(a.name == _HELPER for a in node.names)
        for node in ast.walk(tree)
    )
    asserted = any(
        isinstance(test := node.test, ast.Compare)
        and isinstance(test.left, ast.Call)
        and isinstance(test.left.func, ast.Name)
        and test.left.func.id == _HELPER
        and isinstance(test.ops[0], ast.Eq)
        and isinstance(test.comparators[0], ast.List)
        and not test.comparators[0].elts
        for node in ast.walk(tree)
        if isinstance(node, ast.Assert)
    )
    return imported and asserted


@pytest.mark.parametrize(
    "backend",
    [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
    ids=[*_ALL_APPS, "scaffold"],
)
def test_every_backend_checks_its_secret_path_routes(backend: tuple[str, ...]) -> None:
    path = _REPO_ROOT.joinpath(*backend, "tests", "test_sentry_secret_paths.py")
    assert path.is_file() and _asserts_no_problems(path.read_text(encoding="utf-8")), (
        f"{'/'.join(backend)}/tests/test_sentry_secret_paths.py must assert "
        f"{_HELPER}(app) == [] (from {_MODULE})"
    )


def test_the_check_reads_an_empty_comparison_only() -> None:
    good = f"from {_MODULE} import {_HELPER}\n\ndef test_x():\n    assert {_HELPER}(app) == []\n"
    assert _asserts_no_problems(good)
    assert not _asserts_no_problems(good.replace("== []", "== ['x']"))
    assert not _asserts_no_problems(good.replace(f"from {_MODULE} import {_HELPER}\n", ""))

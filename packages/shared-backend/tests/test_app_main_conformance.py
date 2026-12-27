"""Every backend ``main.py`` (and the scaffold's) shares the request-audit middleware and reads its root path from settings.

The scaffold once carried an inline copy of the JWT audit middleware: it logged raw request paths
(some carry tokens, which ``RequestAuditMiddleware`` replaces with the route template) and every
app made from it inherited that. ``root_path`` comes from ``settings.backend_root_path`` so one
setting moves the whole app; imports sit at the top of the file.
"""

from __future__ import annotations

import ast
from pathlib import Path

import pytest
from platform_shared.infra import render as _render

_REPO_ROOT = Path(__file__).resolve().parents[3]
_MAINS = [f"apps/{app}/backend/app/main.py" for app in _render._list_apps(_REPO_ROOT)] + [
    "infra/templates/scaffold/backend/app/main.py"
]


def _tree(rel: str) -> ast.Module:
    return ast.parse((_REPO_ROOT / rel).read_text(encoding="utf-8"))


def test_every_main_is_walked() -> None:
    assert len(_MAINS) >= 8
    assert all((_REPO_ROOT / rel).exists() for rel in _MAINS)


@pytest.mark.parametrize("rel", _MAINS)
def test_audit_middleware_is_the_shared_one(rel: str) -> None:
    tree = _tree(rel)
    inline = [n.name for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == "set_audit_user"]
    assert not inline, f"{rel} has an inline audit middleware; use RequestAuditMiddleware"
    source = (_REPO_ROOT / rel).read_text(encoding="utf-8")
    assert "app.add_middleware(RequestAuditMiddleware, secret_key=settings.secret_key)" in source


@pytest.mark.parametrize("rel", _MAINS)
def test_root_path_is_not_a_literal(rel: str) -> None:
    for node in ast.walk(_tree(rel)):
        if isinstance(node, ast.keyword) and node.arg == "root_path":
            assert not isinstance(node.value, ast.Constant), f"{rel}: root_path={node.value.value!r}; use settings.backend_root_path"


# main.py files that still import mid-file (MyBookkeeper wires a route table after its first statements);
# a file that no longer does fails `test_pending_late_imports_still_late`, so this list only shrinks.
_LATE_IMPORTS_PENDING = {"apps/mybookkeeper/backend/app/main.py"}


def _late_import_lines(rel: str) -> list[int]:
    body = _tree(rel).body
    first_code = next(
        (i for i, n in enumerate(body) if not isinstance(n, (ast.Import, ast.ImportFrom)) and not (isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant))),
        len(body),
    )
    return [n.lineno for n in body[first_code:] if isinstance(n, (ast.Import, ast.ImportFrom))]


@pytest.mark.parametrize("rel", [m for m in _MAINS if m not in _LATE_IMPORTS_PENDING])
def test_imports_come_before_other_statements(rel: str) -> None:
    assert not _late_import_lines(rel), f"{rel}: imports after other statements at {_late_import_lines(rel)}"


@pytest.mark.parametrize("rel", sorted(_LATE_IMPORTS_PENDING))
def test_pending_late_imports_still_late(rel: str) -> None:
    assert _late_import_lines(rel), f"{rel} has no late imports now: remove it from _LATE_IMPORTS_PENDING"

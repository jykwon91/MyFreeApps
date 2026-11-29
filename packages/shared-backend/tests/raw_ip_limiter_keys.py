"""Find rate limiters keyed on the raw client IP, for the conformance test.

A limiter call is ``<anything>.check(...)``, ``<anything>.retry_after_seconds(...)``
or ``check_with_retry_after(...)``. Its key is raw when it holds a
``get_client_ip(...)`` call that isn't wrapped in ``client_network_key`` /
``network_of``, directly, in an f-string, or through a local variable assigned
from one. ``get_client_ip`` anywhere else (audit rows, log lines, Turnstile's
``remoteip``) is not a limiter key and is not reported.
"""
from __future__ import annotations

import ast
from pathlib import Path

_LIMITER_METHODS = frozenset({"check", "retry_after_seconds"})
_LIMITER_FUNCTIONS = frozenset({"check_with_retry_after"})
_NETWORK_KEYS = frozenset({"client_network_key", "network_of"})
_SCOPES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)


def _called_name(call: ast.Call) -> str | None:
    if isinstance(call.func, ast.Name):
        return call.func.id
    if isinstance(call.func, ast.Attribute):
        return call.func.attr
    return None


def _holds_raw_ip(node: ast.AST, tainted: set[str]) -> bool:
    if isinstance(node, ast.Call):
        name = _called_name(node)
        if name in _NETWORK_KEYS:
            return False
        if name == "get_client_ip":
            return True
    if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load) and node.id in tainted:
        return True
    return any(_holds_raw_ip(child, tainted) for child in ast.iter_child_nodes(node))


def _assigned_names(target: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(target) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}


def _raw_ip_names(scope: ast.AST) -> set[str]:
    """Local names that hold the raw client IP, followed through re-assignments."""
    tainted: set[str] = set()
    while True:
        before = len(tainted)
        for node in ast.walk(scope):
            if isinstance(node, ast.Assign) and _holds_raw_ip(node.value, tainted):
                for target in node.targets:
                    tainted |= _assigned_names(target)
            elif isinstance(node, ast.AnnAssign | ast.NamedExpr) and node.value is not None:
                if _holds_raw_ip(node.value, tainted):
                    tainted |= _assigned_names(node.target)
        if len(tainted) == before:
            return tainted


def _is_limiter_call(call: ast.Call) -> bool:
    if isinstance(call.func, ast.Attribute):
        return call.func.attr in _LIMITER_METHODS
    return isinstance(call.func, ast.Name) and call.func.id in _LIMITER_FUNCTIONS


def raw_ip_limiter_lines(source: str) -> list[int]:
    """Line numbers in ``source`` of limiter calls keyed on the raw client IP."""
    lines: set[int] = set()
    for scope in ast.walk(ast.parse(source)):
        if not isinstance(scope, _SCOPES):
            continue
        tainted = _raw_ip_names(scope)
        for node in ast.walk(scope):
            if isinstance(node, ast.Call) and _is_limiter_call(node):
                arguments = [*node.args, *(k.value for k in node.keywords)]
                if any(_holds_raw_ip(argument, tainted) for argument in arguments):
                    lines.add(node.lineno)
    return sorted(lines)


def raw_ip_limiters_under(root: Path, repo_root: Path) -> list[str]:
    """``path:line`` of every raw-IP limiter key in the Python files under ``root``."""
    return [
        f"{path.relative_to(repo_root)}:{line}"
        for path in sorted(root.rglob("*.py"))
        for line in raw_ip_limiter_lines(path.read_text(encoding="utf-8"))
    ]

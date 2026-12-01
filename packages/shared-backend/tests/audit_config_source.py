"""Read an app's audit configuration and model names from source, for the
conformance tests that check every app without importing it."""
from __future__ import annotations

import ast
from collections.abc import Iterator
from pathlib import Path


def audit_config_names(audit_py: Path, suffix: str) -> set[str]:
    """String names in ``audit_py``'s ``*<suffix>`` frozenset (``_SENSITIVE_FIELDS``,
    ``_SKIP_TABLES``, ``_SKIP_FIELDS``)."""
    tree = ast.parse(audit_py.read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.AnnAssign | ast.Assign):
            targets = [node.target] if isinstance(node, ast.AnnAssign) else node.targets
            if any(isinstance(t, ast.Name) and t.id.endswith(suffix) for t in targets) and node.value:
                names |= {
                    c.value for c in ast.walk(node.value)
                    if isinstance(c, ast.Constant) and isinstance(c.value, str)
                }
    return names


def _model_classes(model_dirs: list[Path]) -> Iterator[ast.ClassDef]:
    for model_dir in model_dirs:
        for path in sorted(model_dir.rglob("*.py")):
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
                if isinstance(node, ast.ClassDef):
                    yield node


def _string_constants(model_dirs: list[Path]) -> dict[str, str]:
    """Module-level ``NAME = "text"`` assignments under ``model_dirs``, for a ``__tablename__`` that names one."""
    return {
        node.targets[0].id: node.value.value
        for path in sorted(d_path for d in model_dirs for d_path in d.rglob("*.py"))
        for node in ast.parse(path.read_text(encoding="utf-8")).body
        if isinstance(node, ast.Assign)
        and len(node.targets) == 1
        and isinstance(node.targets[0], ast.Name)
        and isinstance(node.value, ast.Constant)
        and isinstance(node.value.value, str)
    }


def model_table_names(model_dirs: list[Path]) -> set[str]:
    """Every ``__tablename__`` in the classes under ``model_dirs``: a string literal,
    or a module-level string constant such as the shared mixins' ``CLIENT_ERROR_REPORTS_TABLE``."""
    constants = _string_constants(model_dirs)
    names: set[str] = set()
    for cls in _model_classes(model_dirs):
        for stmt in cls.body:
            if not (
                isinstance(stmt, ast.Assign)
                and any(isinstance(t, ast.Name) and t.id == "__tablename__" for t in stmt.targets)
            ):
                continue
            if isinstance(stmt.value, ast.Constant):
                names.add(stmt.value.value)
            elif isinstance(stmt.value, ast.Name) and stmt.value.id in constants:
                names.add(constants[stmt.value.id])
    return names


def model_attribute_names(model_dirs: list[Path]) -> set[str]:
    """Every annotated class attribute under ``model_dirs``: the mapped column
    attributes, plus relationships, which the listener also never matches."""
    return {
        stmt.target.id
        for cls in _model_classes(model_dirs)
        for stmt in cls.body
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name)
    }

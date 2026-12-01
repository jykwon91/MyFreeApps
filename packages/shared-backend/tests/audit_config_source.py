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


def _assigned(stmt: ast.stmt) -> tuple[list[ast.expr], ast.expr | None]:
    """The targets and value of a plain or annotated assignment; no targets for any other statement."""
    if isinstance(stmt, ast.Assign):
        return stmt.targets, stmt.value
    if isinstance(stmt, ast.AnnAssign):
        return [stmt.target], stmt.value
    return [], None


def _string_constants(tree: ast.Module) -> dict[str, str]:
    """The module's ``NAME = "text"`` and ``NAME: Final = "text"`` assignments."""
    constants: dict[str, str] = {}
    for stmt in tree.body:
        targets, value = _assigned(stmt)
        if isinstance(value, ast.Constant) and isinstance(value.value, str):
            constants |= {t.id: value.value for t in targets if isinstance(t, ast.Name)}
    return constants


def _model_classes(model_dirs: list[Path]) -> Iterator[tuple[ast.ClassDef, dict[str, str]]]:
    """Each class under ``model_dirs`` with the string constants of the module it is in."""
    for model_dir in model_dirs:
        for path in sorted(model_dir.rglob("*.py")):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            constants = _string_constants(tree)
            for node in ast.walk(tree):
                if isinstance(node, ast.ClassDef):
                    yield node, constants


def _base_names(cls: ast.ClassDef) -> set[str]:
    return {
        base.id if isinstance(base, ast.Name) else base.attr
        for base in cls.bases
        if isinstance(base, ast.Name | ast.Attribute)
    }


def _table_name(cls: ast.ClassDef, constants: dict[str, str]) -> str | None:
    """The class's ``__tablename__``: a string literal, or a string constant of its own module."""
    for stmt in cls.body:
        targets, value = _assigned(stmt)
        if not any(isinstance(t, ast.Name) and t.id == "__tablename__" for t in targets):
            continue
        if isinstance(value, ast.Constant) and isinstance(value.value, str):
            return value.value
        if isinstance(value, ast.Name):
            return constants.get(value.id)
    return None


def model_table_names(model_dirs: list[Path]) -> set[str]:
    """Every ``__tablename__`` of the models under ``model_dirs``.

    A mixin that sets one (``ClientErrorReportMixin``) maps no table until a class lists it as a
    base, so its table counts only when a class under ``model_dirs`` does. Every app's directories
    include the shared models, so counting it unconditionally would credit an app that has no such
    model with the table, and a skip entry for it would fail the boot check.
    """
    classes = list(_model_classes(model_dirs))
    bases_in_use = set().union(*(_base_names(cls) for cls, _ in classes))
    return {
        table
        for cls, constants in classes
        if (table := _table_name(cls, constants)) is not None
        and (not cls.name.endswith("Mixin") or cls.name in bases_in_use)
    }


def model_attribute_names(model_dirs: list[Path]) -> set[str]:
    """Every annotated class attribute under ``model_dirs``: the mapped column
    attributes, plus relationships, which the listener also never matches."""
    return {
        stmt.target.id
        for cls, _ in _model_classes(model_dirs)
        for stmt in cls.body
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name)
    }

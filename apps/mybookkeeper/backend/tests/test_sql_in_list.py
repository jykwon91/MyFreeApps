"""Every enum CheckConstraint renders through ``platform_shared``'s ``sql_in_list``,
so a private copy that drifts from it would silently change a constraint."""
import ast
from pathlib import Path

_APP = Path(__file__).resolve().parent.parent / "app"


def test_no_module_defines_its_own_copy() -> None:
    copies = [
        f"{path.relative_to(_APP)}:{node.lineno}"
        for path in _APP.rglob("*.py")
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8")))
        if isinstance(node, ast.FunctionDef) and node.name.lstrip("_") == "sql_in_list"
    ]
    assert copies == []

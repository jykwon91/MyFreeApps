"""Migration 0012 (daily_usage_counters, review_account) is frozen: it imports no app code."""
import ast
from pathlib import Path

_MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0012_add_daily_usage_counters_and_review_account.py"


def test_the_migration_imports_no_app_code() -> None:
    tree = ast.parse(_MIGRATION.read_text(encoding="utf-8"))
    imported: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        if isinstance(node, ast.ImportFrom) and node.module is not None:
            imported.append(node.module)
    assert [name for name in imported if name == "app" or name.startswith("app.")] == []

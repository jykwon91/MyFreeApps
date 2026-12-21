"""The migrated ``chk_extraction_log_context_type`` list, the model's copy and every context a caller logs agree."""
from __future__ import annotations

import ast
import re
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.extraction_log import ExtractionLog

_APP = Path(__file__).resolve().parents[1] / "app"
_QUOTED = re.compile(r"'([a-z_]+)'")


def _model_contexts() -> set[str]:
    constraint = next(
        c for c in ExtractionLog.__table__.constraints if getattr(c, "name", None) == "chk_extraction_log_context_type"
    )
    return set(_QUOTED.findall(str(constraint.sqltext)))


def _logged_contexts() -> set[str]:
    found: set[str] = set()
    for path in _APP.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.keyword) and node.arg == "context_type" and isinstance(node.value, ast.Constant):
                found.add(str(node.value.value))
    return found


async def test_the_migrated_constraint_lists_what_the_model_lists(db: AsyncSession) -> None:
    row = await db.execute(
        text("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'chk_extraction_log_context_type'"),
    )
    migrated = set(_QUOTED.findall(row.scalar_one()))
    assert migrated == _model_contexts()


def test_every_context_a_caller_logs_is_allowed_by_the_constraint() -> None:
    assert _logged_contexts() <= _model_contexts()

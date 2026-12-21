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


def _logged_contexts(sources: dict[str, str] | None = None) -> set[str]:
    """Constants passed as ``context_type=`` and the defaults of parameters named ``context_type``."""
    found: set[str] = set()
    for source in (sources or {str(p): p.read_text() for p in _APP.rglob("*.py")}).values():
        for node in ast.walk(ast.parse(source)):
            if isinstance(node, ast.keyword) and node.arg == "context_type" and isinstance(node.value, ast.Constant):
                found.add(str(node.value.value))
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                args = node.args
                positional = args.posonlyargs + args.args
                pairs = list(zip(positional[len(positional) - len(args.defaults):], args.defaults))
                pairs += [(a, d) for a, d in zip(args.kwonlyargs, args.kw_defaults) if d is not None]
                found.update(
                    str(d.value) for a, d in pairs if a.arg == "context_type" and isinstance(d, ast.Constant)
                )
    return found


async def test_the_migrated_constraint_lists_what_the_model_lists(db: AsyncSession) -> None:
    row = await db.execute(
        text("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'chk_extraction_log_context_type'"),
    )
    migrated = set(_QUOTED.findall(row.scalar_one()))
    assert migrated == _model_contexts()


def test_every_context_a_caller_logs_is_allowed_by_the_constraint() -> None:
    assert _logged_contexts() <= _model_contexts()


def test_a_context_type_parameter_default_is_scanned() -> None:
    source = "def build(x, *, context_type: str = 'kw_default'):\n    pass\nasync def b(context_type='pos_default'):\n    pass\n"
    assert _logged_contexts({"m": source}) == {"kw_default", "pos_default"}

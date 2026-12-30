"""The pre-call ceiling check and the call's note run back to back, with nothing that yields between them.

``refuse_past_real_ceiling`` reads the charge's refund state again after its last ``await``. From there a
caller must note its call before yielding: otherwise a concurrent check of the same request could refund
the charge in between, and the call would go out on a refunded charge. The interleaving itself is pinned
in ``test_ai_ceiling_check_refund_race.py``; this pins the shape that keeps it closed.
"""
from __future__ import annotations

import ast
import inspect
import textwrap
from collections.abc import Callable
from typing import Any

import pytest

from app.services.ai_usage import ai_quota_service, tavily_spend
from app.services.extraction import claude_service

_YIELDS = (ast.Await, ast.AsyncWith, ast.AsyncFor, ast.Yield, ast.YieldFrom)


def _body(func: Callable[..., Any]) -> list[ast.stmt]:
    node = ast.parse(textwrap.dedent(inspect.getsource(func))).body[0]
    assert isinstance(node, ast.AsyncFunctionDef)
    return node.body


def _calls(stmt: ast.stmt, name: str) -> bool:
    for node in ast.walk(stmt):
        if not isinstance(node, ast.Call):
            continue
        func = node.func
        if (isinstance(func, ast.Attribute) and func.attr == name) or (isinstance(func, ast.Name) and func.id == name):
            return True
    return False


def _yielding(stmts: list[ast.stmt]) -> list[str]:
    return [ast.unparse(s).splitlines()[0] for s in stmts for n in ast.walk(s) if isinstance(n, _YIELDS)]


@pytest.mark.parametrize(
    "func", [claude_service.call_claude_with_meta, tavily_spend.metered_search.__wrapped__],
    ids=["claude_call", "tavily_search"],
)
def test_nothing_yields_between_the_ceiling_check_and_the_note(func: Callable[..., Any]) -> None:
    body = _body(func)
    checks = [i for i, s in enumerate(body) if _calls(s, "refuse_past_real_ceiling")]
    notes = [i for i, s in enumerate(body) if _calls(s, "note_claude_call")]
    assert len(checks) == 1 and len(notes) == 1, "the check and the note must each be one top-level statement"
    check, note = checks[0], notes[0]
    assert check < note
    assert not _yielding(body[check + 1:note])
    assert not _yielding([body[note]])


def test_the_refund_recheck_follows_the_ceiling_checks_last_await() -> None:
    body = _body(ai_quota_service.refuse_past_real_ceiling)
    rechecks = [
        i for i, s in enumerate(body)
        if isinstance(s, ast.If) and any(isinstance(n, ast.Attribute) and n.attr == "refund_state" for n in ast.walk(s.test))
    ]
    assert len(rechecks) == 1, "the refund re-check must be one top-level statement, outside the unit_of_work block"
    passing_return = next(
        i for i, s in enumerate(body) if isinstance(s, ast.If) and any(isinstance(n, ast.Return) for n in s.body)
    )
    last_yield = max(i for i, s in enumerate(body[:passing_return]) if _yielding([s]))
    assert last_yield < rechecks[0] < passing_return, "the re-check must come after the last await and before the return"

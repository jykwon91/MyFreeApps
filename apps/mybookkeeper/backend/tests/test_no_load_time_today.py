"""Test modules must not read today's date when they load.

A module-level ``_TODAY = datetime.now(...).date()`` (or a payload dict built
with ``utc_today()`` across several lines) is fixed when pytest imports the
file. If the run crosses UTC midnight before the test runs, the value is a day
stale and date-checking tests fail. Call ``tests.utc_today.utc_today()``
inside the test (or a fixture) instead.

The check walks each module's syntax tree, so a call is found however the
statement is laid out. Function bodies run later and are skipped; their
decorators and default values run at import and are checked.
"""
import ast
from pathlib import Path

_TESTS_DIR = Path(__file__).parent
_CLOCK_READS = frozenset({"now", "today", "utcnow", "utc_today", "utc_today_params"})


def _called_name(call: ast.Call) -> str | None:
    if isinstance(call.func, ast.Attribute):
        return call.func.attr
    if isinstance(call.func, ast.Name):
        return call.func.id
    return None


class _ImportTimeClockReads(ast.NodeVisitor):
    def __init__(self) -> None:
        self.lines: list[int] = []

    def visit_Call(self, node: ast.Call) -> None:
        if _called_name(node) in _CLOCK_READS:
            self.lines.append(node.lineno)
        self.generic_visit(node)

    def _visit_function(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
        for expr in [*node.decorator_list, *node.args.defaults, *node.args.kw_defaults]:
            if expr is not None:
                self.visit(expr)

    visit_FunctionDef = _visit_function
    visit_AsyncFunctionDef = _visit_function

    def visit_Lambda(self, node: ast.Lambda) -> None:
        return None


def _offenders(path: Path) -> list[str]:
    visitor = _ImportTimeClockReads()
    visitor.visit(ast.parse(path.read_text(encoding="utf-8")))
    return [f"{path.relative_to(_TESTS_DIR)}:{line}" for line in visitor.lines]


def test_no_test_module_reads_today_at_import() -> None:
    offenders = [hit for path in sorted(_TESTS_DIR.rglob("*.py")) for hit in _offenders(path)]
    assert offenders == [], "\n".join(offenders)

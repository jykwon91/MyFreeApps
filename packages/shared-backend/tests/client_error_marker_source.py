"""Reads test source for the tests that look a stored client error report up by its text, and checks the text.

Report text is scrubbed before it is stored, so such a test must send, and look up, a marker
``scrub_proof_marker`` made. These checks read the source (Python tests and MyBookkeeper's TypeScript
E2E specs) and name every lookup whose text came from anywhere else.
"""
from __future__ import annotations

import ast
import re
from pathlib import Path
from typing import Final

WHY: Final = (
    "A report's text is scrubbed before it is stored, and a random hyphenated uuid4 is sometimes rewritten "
    "(its digits can read as an EIN), so a lookup by it fails at random and, in an E2E test, leaves the report "
    "behind. Make the marker with scrub_proof_marker(\"some-prefix\") (Python, platform_shared.testing) or "
    "scrubProofMarker(\"some-prefix\") (TypeScript, e2e/fixtures/scrub-proof-marker.ts) and use it for both the send and the lookup."
)

# Broad on purpose: finds a file that looks a report up by its text however it is spelled.
_PYTHON_LOOKUP: Final = re.compile(
    r"ClientErrorReport\.message\s*(?:==|\.(?:contains|icontains|like|ilike|startswith|endswith)\()"
    r"|==\s*ClientErrorReport\.message\b"
    r"|filter_by\([^)]*\bmessage\s*="
)
_STRING_MATCHERS: Final = frozenset({"contains", "icontains", "like", "ilike", "startswith", "endswith"})
_HELPER: Final = "scrub_proof_marker"


def marker_problem_report(problems: dict[str, list[str]]) -> str:
    """A failure message: each file, then what is wrong at each of its lookups."""
    return "\n".join(f"{name}:\n" + "\n".join(f"  - {line}" for line in lines) for name, lines in problems.items())


def python_lookup_files(tests_dir: Path) -> list[Path]:
    """Every test module under ``tests_dir``, subfolders included, that looks a report up by its text."""
    return sorted(path for path in tests_dir.rglob("*.py") if _PYTHON_LOOKUP.search(path.read_text(encoding="utf-8")))


def _is_message_column(node: ast.expr) -> bool:
    return (
        isinstance(node, ast.Attribute)
        and node.attr == "message"
        and isinstance(node.value, ast.Name)
        and node.value.id == "ClientErrorReport"
    )


def _lookup_operands(tree: ast.AST) -> list[ast.expr]:
    """The expression each lookup compares ``ClientErrorReport.message`` with."""
    operands: list[ast.expr] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Compare) and len(node.ops) == 1 and isinstance(node.ops[0], ast.Eq):
            left, right = node.left, node.comparators[0]
            if _is_message_column(left):
                operands.append(right)
            elif _is_message_column(right):
                operands.append(left)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr in _STRING_MATCHERS and _is_message_column(node.func.value) and node.args:
                operands.append(node.args[0])
            elif node.func.attr == "filter_by":
                operands.extend(keyword.value for keyword in node.keywords if keyword.arg == "message")
    return operands


class _Source:
    """The assignments, functions and calls of one module, for tracing where a lookup's text came from."""

    def __init__(self, tree: ast.AST) -> None:
        nodes = list(ast.walk(tree))
        self.assignments: dict[str, list[ast.expr]] = {}
        for node in nodes:
            if isinstance(node, ast.Assign):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        self.assignments.setdefault(target.id, []).append(node.value)
            elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
                self.assignments.setdefault(node.target.id, []).append(node.value)
        self.functions: dict[str, ast.FunctionDef | ast.AsyncFunctionDef] = {
            node.name: node for node in nodes if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        }
        self.calls = [node for node in nodes if isinstance(node, ast.Call)]

    def returns(self, function: ast.FunctionDef | ast.AsyncFunctionDef) -> list[ast.expr]:
        return [node.value for node in ast.walk(function) if isinstance(node, ast.Return) and node.value is not None]

    def parameter_sources(self, name: str) -> list[ast.expr] | None:
        """What every call passes for parameter ``name``; None when no function has that parameter.

        An empty list means a function takes it and nothing in the module calls that function.
        """
        found = False
        passed: list[ast.expr] = []
        for function in self.functions.values():
            positional = [arg.arg for arg in [*function.args.posonlyargs, *function.args.args]]
            if name not in [*positional, *(arg.arg for arg in function.args.kwonlyargs)]:
                continue
            found = True
            for call in self.calls:
                if not (isinstance(call.func, ast.Name) and call.func.id == function.name):
                    continue
                by_keyword = [keyword.value for keyword in call.keywords if keyword.arg == name]
                if by_keyword:
                    passed.extend(by_keyword)
                elif name in positional and positional.index(name) < len(call.args):
                    passed.append(call.args[positional.index(name)])
        return passed if found else None

    def why_not_scrub_proof(self, expr: ast.expr, seen: set[str]) -> str | None:
        """Why ``expr`` is not text ``scrub_proof_marker`` made, or None when it is."""
        if isinstance(expr, ast.Await):
            return self.why_not_scrub_proof(expr.value, seen)
        if isinstance(expr, ast.Call):
            callee = expr.func
            if (isinstance(callee, ast.Name) and callee.id == _HELPER) or (isinstance(callee, ast.Attribute) and callee.attr == _HELPER):
                return None
            if isinstance(callee, ast.Name) and callee.id in self.functions:
                returned = self.returns(self.functions[callee.id])
                if not returned:
                    return f"{callee.id}() returns nothing"
                return next((r for e in returned if (r := self.why_not_scrub_proof(e, seen))), None)
            return f"{ast.unparse(expr)} is not made by {_HELPER}"
        if isinstance(expr, ast.Name):
            if expr.id in seen:
                return None
            seen.add(expr.id)
            values = self.assignments.get(expr.id, [])
            passed = self.parameter_sources(expr.id)
            if not values and passed is None:
                return f"{expr.id} is not assigned from {_HELPER} anywhere in the module"
            if passed is not None and not passed and not values:
                return f"{expr.id} is a parameter nothing in the module passes {_HELPER} text to"
            for source in [*values, *(passed or [])]:
                if reason := self.why_not_scrub_proof(source, seen):
                    return f"{expr.id}: {reason}"
            return None
        return f"{ast.unparse(expr)} is not made by {_HELPER}"


def python_marker_problems(source: str) -> list[str]:
    """One line per lookup of a report by text whose text did not come from ``scrub_proof_marker``.

    Every assignment of the looked-up name in the module is checked, not just one, and a parameter is
    followed back to what its callers pass.
    """
    tree = ast.parse(source)
    operands = _lookup_operands(tree)
    if not operands:
        return ["a lookup of a report by its text was found but not understood; compare ClientErrorReport.message with a plain name"]
    module = _Source(tree)
    problems: list[str] = []
    for operand in operands:
        if reason := module.why_not_scrub_proof(operand, set()):
            problems.append(f"line {operand.lineno}: looks a report up by `{ast.unparse(operand)}`, but {reason}")
    return problems


# --- MyBookkeeper's TypeScript E2E specs ---

_TS_LOOKUP: Final = re.compile(r"message_contains|client-error-reports|storedClientErrorReports|deleteClientErrorReports")
_TS_FIXTURE_IMPORT: Final = re.compile(r"import\s*\{([^}]*)\}\s*from\s*\"[^\"]*client-error-reports\"")
_TS_LOOKUP_FUNCTIONS: Final = frozenset({"storedClientErrorReports", "deleteClientErrorReports"})
_TS_HELPER_IMPORT: Final = re.compile(r"import\s*\{[^}]*\bscrubProofMarker\b[^}]*\}\s*from\s*\"[^\"]*scrub-proof-marker\"")
_TS_PARAM_LOOKUP: Final = re.compile(r"message_contains\s*:\s*([^}]+?)\s*[}]")
_TS_MARKER_CALL: Final = re.compile(r"^scrubProofMarker\(\s*\"([^\"]*)\"\s*\)$")


def e2e_lookup_specs(e2e_dir: Path) -> list[Path]:
    """Every E2E spec under ``e2e_dir``, subfolders included, that looks a client error report up."""
    return sorted(path for path in e2e_dir.rglob("*.spec.ts") if _TS_LOOKUP.search(path.read_text(encoding="utf-8")))


def _ts_lookup_calls(source: str) -> list[re.Pattern[str]]:
    """A pattern per local name the fixture's lookup functions are imported under (``a as b`` included)."""
    names: set[str] = set()
    for imported in _TS_FIXTURE_IMPORT.findall(source):
        for item in imported.split(","):
            original, _, alias = item.strip().partition(" as ")
            if original.strip() in _TS_LOOKUP_FUNCTIONS:
                names.add((alias or original).strip())
    return [re.compile(rf"\b{re.escape(name)}\(\s*[^,()]+,\s*([^)]*?)\s*\)") for name in sorted(names)]


def e2e_marker_problems(source: str) -> list[str]:
    """One line per lookup in an E2E spec whose marker is not a ``scrubProofMarker("prefix")`` constant of the spec."""
    operands: list[str] = list(_TS_PARAM_LOOKUP.findall(source))
    for pattern in _ts_lookup_calls(source):
        operands.extend(pattern.findall(source))
    problems: list[str] = []
    if not operands:
        problems.append("a lookup of a client error report was found but not understood; pass the marker as a plain name")
    if not _TS_HELPER_IMPORT.search(source):
        problems.append("it does not import scrubProofMarker from the scrub-proof-marker fixture")
    for operand in sorted(set(operands)):
        if not re.fullmatch(r"[A-Za-z_]\w*", operand):
            problems.append(f"looks a report up by `{operand}`, which is not a plain name assigned from scrubProofMarker")
            continue
        assigned = re.findall(rf"\b(?:const|let|var)\s+{re.escape(operand)}\b[^=;]*=\s*([^;]+);", source)
        if not assigned:
            problems.append(f"looks a report up by `{operand}`, which is not assigned from scrubProofMarker in this spec")
        problems.extend(
            f"looks a report up by `{operand}`, but it is `{value.strip()}`, not scrubProofMarker(\"prefix\")"
            for value in assigned
            if not _TS_MARKER_CALL.match(value.strip())
        )
    return problems


def e2e_marker_prefixes(source: str) -> list[str]:
    """The literal prefixes a spec passes to ``scrubProofMarker``; one that isn't a literal is a problem above."""
    return re.findall(r"scrubProofMarker\(\s*\"([^\"]*)\"\s*\)", source)

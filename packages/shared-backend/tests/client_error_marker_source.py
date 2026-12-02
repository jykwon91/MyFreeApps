"""Reads test source for the tests that look a stored client error report up by its text, and checks the text.

Report text is scrubbed before it is stored, so such a test must send, and look up, a marker
``scrub_proof_marker`` made. These checks read the source (Python tests and MyBookkeeper's TypeScript
E2E specs) and name every lookup whose text came from anywhere else. A lookup whose text it cannot
follow to a ``scrub_proof_marker`` call in the same module (a parameter, a helper's return value) is
reported too: mint the marker in the function that looks the report up.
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
        elif (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.func.attr in _STRING_MATCHERS
            and _is_message_column(node.func.value)
            and node.args
        ):
            operands.append(node.args[0])
    return operands


def _assignments(tree: ast.AST) -> dict[str, list[ast.expr]]:
    """Every value each plain name is assigned anywhere in the module, in source order."""
    assigned: dict[str, list[ast.expr]] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    assigned.setdefault(target.id, []).append(node.value)
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            assigned.setdefault(node.target.id, []).append(node.value)
    return assigned


def _is_helper_call(node: ast.expr) -> bool:
    if not isinstance(node, ast.Call):
        return False
    callee = node.func
    return (isinstance(callee, ast.Name) and callee.id == _HELPER) or (isinstance(callee, ast.Attribute) and callee.attr == _HELPER)


def python_marker_problems(source: str) -> list[str]:
    """One line per lookup of a report by text whose text did not come from ``scrub_proof_marker``.

    Every assignment of the looked-up name in the module is checked, not just one, and a bad assignment
    is reported at its own line.
    """
    tree = ast.parse(source)
    operands = _lookup_operands(tree)
    if not operands:
        return ["a lookup of a report by its text was found but not understood; compare ClientErrorReport.message with a plain name"]
    assigned = _assignments(tree)
    problems: list[str] = []
    for operand in operands:
        if _is_helper_call(operand):
            continue
        if not isinstance(operand, ast.Name):
            problems.append(f"line {operand.lineno}: looks a report up by `{ast.unparse(operand)}`, which is not made by {_HELPER}")
        elif not assigned.get(operand.id):
            problems.append(
                f"line {operand.lineno}: looks a report up by `{operand.id}`, which is not assigned from {_HELPER} "
                f"in this module (a parameter or a helper's return value cannot be followed; make the marker where it is looked up)"
            )
        else:
            problems.extend(
                f"line {value.lineno}: `{operand.id}` is assigned `{ast.unparse(value)}`, not {_HELPER}(...)"
                for value in assigned[operand.id]
                if not _is_helper_call(value)
            )
    return list(dict.fromkeys(problems))


# --- MyBookkeeper's TypeScript E2E specs ---

# The endpoint a spec calls directly, or the fixture functions that call it. Not the fixture's import path,
# which a spec that only waits for a report to be sent also has.
_TS_LOOKUP: Final = re.compile(r"/test/client-error-reports|\b(?:storedClientErrorReports|deleteClientErrorReports)\b")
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

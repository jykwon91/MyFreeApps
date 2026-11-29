"""The backend scaffold keeps working as platform_shared changes.

new_app copies infra/templates/scaffold/backend. Its modules call platform_shared factories and
builders, and a shared change that adds a required argument (#2514 made ``get_user_manager`` a
required argument of ``make_strict_superuser_gate``) is only made by hand in each app. The template
was missed, ``import app.main`` raised TypeError in every generated app, and nothing ran the
template, so nothing noticed. These checks catch that class in the always-run shared-backend suite:
every call the template makes into platform_shared must still match the shared signature, and CI
must keep generating a backend from the template and running it (the ``backend-scaffold`` job).
"""

from __future__ import annotations

import ast
import importlib
import inspect
from pathlib import Path

import pytest

from tests.workflow_steps import cannot_fail, steps_running

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCAFFOLD_BACKEND = _REPO_ROOT / "infra" / "templates" / "scaffold" / "backend"
_CI_WORKFLOW = _REPO_ROOT / ".github" / "workflows" / "ci-shared-backend.yml"
_CI_JOB = "backend-scaffold"
_CI_COMMANDS = (
    'uv run python -c "import app.main"',
    "uv run python -m pytest -q --timeout=60 tests",
)
_SHARED = "platform_shared"
_PLACEHOLDER = object()


def _shared_imports(tree: ast.Module) -> dict[str, object]:
    """Every name the module imports from platform_shared, as the object it resolves to."""
    names: dict[str, object] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module and node.module.split(".")[0] == _SHARED:
            module = importlib.import_module(node.module)
            for alias in node.names:
                # A submodule imported by name (from platform_shared.x import y) can be either.
                names[alias.asname or alias.name] = getattr(module, alias.name)
    return names


def _mismatches(path: Path, root: Path) -> list[str]:
    """Calls in one template file that don't fit the signature of the shared callable they name.

    Each is reported as ``path`` relative to ``root``."""
    tree = ast.parse(path.read_text(encoding="utf-8"))
    imported = _shared_imports(tree)
    problems: list[str] = []
    for node in ast.walk(tree):
        if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)):
            continue
        target = imported.get(node.func.id)
        if target is None or not callable(target):
            continue
        # A splat hides which arguments are passed, so the call can't be judged from source.
        if any(isinstance(arg, ast.Starred) for arg in node.args) or any(
            keyword.arg is None for keyword in node.keywords
        ):
            continue
        try:
            signature = inspect.signature(target)
        except (TypeError, ValueError):
            continue
        try:
            signature.bind(
                *[_PLACEHOLDER] * len(node.args),
                **{keyword.arg: _PLACEHOLDER for keyword in node.keywords if keyword.arg},
            )
        except TypeError as error:
            problems.append(
                f"{path.relative_to(root)}:{node.lineno}: {node.func.id}(...) {error}"
            )
    return problems


_TEMPLATE_FILES = sorted(
    path for path in _SCAFFOLD_BACKEND.rglob("*.py") if "__pycache__" not in path.parts
)


def test_the_template_has_backend_modules_to_check() -> None:
    assert any(path.name == "permissions.py" for path in _TEMPLATE_FILES), (
        "the scaffold's app/core/permissions.py, where the strict superuser gate is built, is gone"
    )


@pytest.mark.parametrize("path", _TEMPLATE_FILES, ids=lambda path: str(path.relative_to(_SCAFFOLD_BACKEND)))
def test_every_shared_call_in_the_template_fits_the_shared_signature(path: Path) -> None:
    problems = _mismatches(path, _REPO_ROOT)
    assert not problems, (
        "the scaffold calls platform_shared in a way its current signature refuses, so every new app "
        "fails at import. Update the template the way the apps were updated: " + "; ".join(problems)
    )


def test_a_call_missing_a_required_shared_argument_is_reported(tmp_path: Path) -> None:
    """The template's own regression, kept as a fixture: the gate built without get_user_manager."""
    module = tmp_path / "permissions.py"
    module.write_text(
        "from platform_shared.core.permissions import make_strict_superuser_gate\n"
        "gate = make_strict_superuser_gate(\n"
        "    current_active_user=None, get_db=None, verify_totp_step_up=None,\n"
        "    decode_token_auth_time=None,\n"
        ")\n",
        encoding="utf-8",
    )
    problems = _mismatches(module, tmp_path)
    assert len(problems) == 1
    assert "get_user_manager" in problems[0]


@pytest.mark.parametrize("command", _CI_COMMANDS)
def test_ci_imports_and_tests_a_generated_backend_in_a_step_that_can_fail(command: str) -> None:
    workflow = _CI_WORKFLOW.read_text(encoding="utf-8")
    steps = [(job, step) for job, step in steps_running(workflow, command) if job.get("name") == _CI_JOB]
    assert steps, (
        f"{_CI_WORKFLOW.relative_to(_REPO_ROOT)} has no {_CI_JOB} job step running `{command}` on the "
        "generated app, so the scaffold backend can break unseen."
    )
    assert any(not cannot_fail(job) and not cannot_fail(step) for job, step in steps), (
        f"{_CI_WORKFLOW.relative_to(_REPO_ROOT)} runs `{command}` only in a step that can't fail "
        "(continue-on-error: true, or an if: that is always false)."
    )

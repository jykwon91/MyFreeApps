"""The backend scaffold keeps working as platform_shared changes.

new_app copies infra/templates/scaffold/backend. Its modules call platform_shared factories and
builders, and a shared change that adds a required argument (#2514 made ``get_user_manager`` a
required argument of ``make_strict_superuser_gate``) is only made by hand in each app. The template
was missed, ``import app.main`` raised TypeError in every generated app, and nothing ran the
template, so nothing noticed. These checks catch that class in the always-run shared-backend suite:
every call the template makes into platform_shared must still match the shared signature, and CI
must keep generating a backend from the template and running it (the ``backend-scaffold`` job).

The signature check reads source. It resolves a call's callee through ``from platform_shared.x import
y``, ``import platform_shared.x as y`` and ``import platform_shared.x``, then through attributes on a
module or class (``EmailService.from_settings``). A call that passes ``*args`` or ``**kwargs`` is
still checked for the arguments it names, but not for ones the splat may supply. A call on an
instance, or whose callee isn't a plain name or attribute chain, is out of reach and skipped.
"""

from __future__ import annotations

import ast
import importlib
import inspect
import sys
from pathlib import Path
from types import ModuleType

import pytest
import yaml

from tests.workflow_steps import cannot_fail, steps_running

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCAFFOLD_BACKEND = _REPO_ROOT / "infra" / "templates" / "scaffold" / "backend"
_CI_WORKFLOW = _REPO_ROOT / ".github" / "workflows" / "ci-shared-backend.yml"
_CI_ENTRY = _REPO_ROOT / ".github" / "workflows" / "ci.yml"
_CI_JOB = "backend-scaffold"
_CI_COMMANDS = (
    'uv run python -c "import app.main"',
    "uv run python -m pytest -q --timeout=60 tests",
)
_SHARED = "platform_shared"
_PLACEHOLDER = object()

_Unresolved = list[tuple[int, str]]


def _is_shared(module: str) -> bool:
    return module == _SHARED or module.startswith(f"{_SHARED}.")


def _shared_imports(tree: ast.Module) -> tuple[dict[str, object], _Unresolved]:
    """Every name the module binds from platform_shared, as the object it resolves to.

    A name that doesn't resolve (a missing module, or a name the module no longer has) comes back
    as ``(line, message)``: the generated app would fail on that import.
    """
    names: dict[str, object] = {}
    unresolved: _Unresolved = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.level == 0 and node.module and _is_shared(node.module):
            try:
                module = importlib.import_module(node.module)
            except ModuleNotFoundError:
                unresolved.append((node.lineno, f"cannot import module {node.module}"))
                continue
            for alias in node.names:
                try:
                    bound: object = getattr(module, alias.name)
                except AttributeError:
                    # Not an attribute until something imports it: `from pkg import submodule`.
                    try:
                        bound = importlib.import_module(f"{node.module}.{alias.name}")
                    except ModuleNotFoundError:
                        unresolved.append((node.lineno, f"cannot import {alias.name} from {node.module}"))
                        continue
                names[alias.asname or alias.name] = bound
        elif isinstance(node, ast.Import):
            for alias in node.names:
                if not _is_shared(alias.name):
                    continue
                try:
                    module = importlib.import_module(alias.name)
                except ModuleNotFoundError:
                    unresolved.append((node.lineno, f"cannot import module {alias.name}"))
                    continue
                # `import a.b.c as x` binds the submodule; `import a.b.c` binds `a`, now holding it.
                if alias.asname:
                    names[alias.asname] = module
                else:
                    names[_SHARED] = importlib.import_module(_SHARED)
    return names, unresolved


def _callee(func: ast.expr, imported: dict[str, object]) -> tuple[object | None, str, str | None]:
    """The shared object a call's function names, its dotted name, and why it can't be found.

    ``(None, name, None)`` means the callee isn't something this check can see.
    """
    attributes: list[str] = []
    node = func
    while isinstance(node, ast.Attribute):
        attributes.append(node.attr)
        node = node.value
    if not isinstance(node, ast.Name) or node.id not in imported:
        return None, "", None
    target = imported[node.id]
    dotted = node.id
    for attribute in reversed(attributes):
        if not (inspect.ismodule(target) or inspect.isclass(target)):
            return None, dotted, None  # an instance's attributes are its own business
        dotted = f"{dotted}.{attribute}"
        try:
            target = getattr(target, attribute)
        except AttributeError:
            if isinstance(target, ModuleType):
                try:
                    target = importlib.import_module(f"{target.__name__}.{attribute}")
                    continue
                except ModuleNotFoundError:
                    pass
            return None, dotted, f"{dotted} does not exist"
    return target, dotted, None


def _binding_error(signature: inspect.Signature, call: ast.Call) -> str | None:
    """Why the arguments the call names can't bind to the signature, or None."""
    positional: list[object] = []
    for argument in call.args:
        if isinstance(argument, ast.Starred):
            break
        positional.append(_PLACEHOLDER)
    keywords = {keyword.arg: _PLACEHOLDER for keyword in call.keywords if keyword.arg}
    splatted = len(positional) != len(call.args) or any(keyword.arg is None for keyword in call.keywords)
    try:
        # A splat may supply any argument not named, so only an excess or unknown one is an error.
        (signature.bind_partial if splatted else signature.bind)(*positional, **keywords)
    except TypeError as error:
        return str(error)
    return None


def _mismatches(path: Path, root: Path) -> list[str]:
    """Calls and imports in one template file that platform_shared no longer accepts.

    Each is reported as ``path`` relative to ``root``.
    """
    tree = ast.parse(path.read_text(encoding="utf-8"))
    imported, unresolved = _shared_imports(tree)
    where = path.relative_to(root)
    problems = [f"{where}:{line}: {message}" for line, message in unresolved]
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        target, dotted, missing = _callee(node.func, imported)
        if missing:
            problems.append(f"{where}:{node.lineno}: {missing}")
            continue
        if target is None or not callable(target):
            continue
        try:
            signature = inspect.signature(target)
        except (TypeError, ValueError):
            continue
        error = _binding_error(signature, node)
        if error:
            problems.append(f"{where}:{node.lineno}: {dotted}(...) {error}")
    return problems


_TEMPLATE_FILES = sorted(
    path for path in _SCAFFOLD_BACKEND.rglob("*.py") if "__pycache__" not in path.parts
)


def test_the_template_has_backend_modules_to_check() -> None:
    assert any(path.name == "permissions.py" for path in _TEMPLATE_FILES), (
        "the scaffold's app/core/permissions.py, where the strict superuser gate is built, is gone"
    )
    assert any(path.name == "email_sender.py" for path in _TEMPLATE_FILES)


@pytest.mark.parametrize("path", _TEMPLATE_FILES, ids=lambda path: str(path.relative_to(_SCAFFOLD_BACKEND)))
def test_every_shared_call_in_the_template_fits_the_shared_signature(path: Path) -> None:
    problems = _mismatches(path, _REPO_ROOT)
    assert not problems, (
        "the scaffold calls platform_shared in a way it no longer accepts, so every new app "
        "fails at import. Update the template the way the apps were updated: " + "; ".join(problems)
    )


def _check(tmp_path: Path, source: str) -> list[str]:
    module = tmp_path / "module.py"
    module.write_text(source, encoding="utf-8")
    return _mismatches(module, tmp_path)


_GATE_IMPORT = "from platform_shared.core.permissions import make_strict_superuser_gate\n"
_GATE_WITHOUT_USER_MANAGER = (
    "make_strict_superuser_gate(current_active_user=a, get_db=b, verify_totp_step_up=c, "
    "decode_token_auth_time=d)\n"
)


class TestTheCheckerReportsWhatItShould:
    """Each fixture is a mistake the real template could make, and a correct twin that must pass."""

    def test_a_call_missing_a_required_shared_argument(self, tmp_path: Path) -> None:
        """The template's own regression: the gate built without get_user_manager."""
        [problem] = _check(tmp_path, _GATE_IMPORT + _GATE_WITHOUT_USER_MANAGER)
        assert "get_user_manager" in problem

    def test_an_attribute_call_on_an_imported_class(self, tmp_path: Path) -> None:
        wrong = "from platform_shared.services.email_service import EmailService\nEmailService.from_settings()\n"
        right = "from platform_shared.services.email_service import EmailService\nEmailService.from_settings(s)\n"
        [problem] = _check(tmp_path, wrong)
        assert "EmailService.from_settings" in problem
        assert _check(tmp_path, right) == []

    def test_an_aliased_module_import(self, tmp_path: Path) -> None:
        wrong = "import platform_shared.core.permissions as perms\nperms." + _GATE_WITHOUT_USER_MANAGER
        right = wrong.replace("decode_token_auth_time=d)", "decode_token_auth_time=d, get_user_manager=e)")
        [problem] = _check(tmp_path, wrong)
        assert "get_user_manager" in problem
        assert _check(tmp_path, right) == []

    def test_a_plain_module_import_binds_the_top_package(self, tmp_path: Path) -> None:
        wrong = (
            "import platform_shared.core.permissions\n"
            "platform_shared.core.permissions." + _GATE_WITHOUT_USER_MANAGER
        )
        [problem] = _check(tmp_path, wrong)
        assert "get_user_manager" in problem

    def test_an_attribute_the_shared_module_lacks(self, tmp_path: Path) -> None:
        [problem] = _check(
            tmp_path, "import platform_shared.core.permissions as perms\nperms.make_a_gate_that_never_existed()\n"
        )
        assert "perms.make_a_gate_that_never_existed does not exist" in problem

    def test_a_keyword_the_shared_callable_does_not_take_alongside_a_splat(self, tmp_path: Path) -> None:
        source = _GATE_IMPORT + "make_strict_superuser_gate(current_active_user=a, not_a_parameter=1, **rest)\n"
        [problem] = _check(tmp_path, source)
        assert "not_a_parameter" in problem

    def test_a_splat_may_supply_what_the_call_does_not_name(self, tmp_path: Path) -> None:
        assert _check(tmp_path, _GATE_IMPORT + "make_strict_superuser_gate(current_active_user=a, **rest)\n") == []
        assert _check(tmp_path, _GATE_IMPORT + "make_strict_superuser_gate(*rest, get_db=b)\n") == []

    def test_too_many_positional_arguments_before_a_splat(self, tmp_path: Path) -> None:
        source = _GATE_IMPORT + "make_strict_superuser_gate(1, 2, 3, 4, 5, 6, 7, *rest)\n"
        assert len(_check(tmp_path, source)) == 1

    def test_a_name_the_shared_module_no_longer_has(self, tmp_path: Path) -> None:
        [problem] = _check(tmp_path, "from platform_shared.core.permissions import make_a_gate_that_never_existed\n")
        assert "cannot import make_a_gate_that_never_existed from platform_shared.core.permissions" in problem

    def test_a_shared_module_that_is_gone(self, tmp_path: Path) -> None:
        [problem] = _check(tmp_path, "from platform_shared.core.never_existed import thing\n")
        assert "cannot import module platform_shared.core.never_existed" in problem

    def test_a_submodule_imported_by_name_resolves_before_anything_imported_it(
        self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        infra = importlib.import_module("platform_shared.infra")
        monkeypatch.delitem(sys.modules, "platform_shared.infra.compose_duration", raising=False)
        monkeypatch.delattr(infra, "compose_duration", raising=False)
        source = "from platform_shared.infra import compose_duration\ncompose_duration.nothing_to_see()\n"
        tree = ast.parse(source)

        imported, unresolved = _shared_imports(tree)

        assert unresolved == []
        assert imported["compose_duration"].__name__ == "platform_shared.infra.compose_duration"  # type: ignore[attr-defined]
        [problem] = _check(tmp_path, source)
        assert "compose_duration.nothing_to_see does not exist" in problem

    def test_a_call_on_something_not_from_platform_shared_is_not_judged(self, tmp_path: Path) -> None:
        assert _check(tmp_path, "from fastapi import Depends\nDepends(1, 2, 3, 4, 5)\nlocal.thing(1)\n") == []


def _ci_job() -> dict[str, object]:
    return yaml.safe_load(_CI_WORKFLOW.read_text(encoding="utf-8"))["jobs"][_CI_JOB]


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


class TestTheCiJobRunsWhereItCanBreak:
    """The job resolves dependencies afresh (the template ships no uv.lock), so a pull request runs
    it only when ci.yml's flag says its inputs changed. The nightly run and a weekly schedule always run it."""

    def test_a_pull_request_runs_it_only_when_the_flag_says_so(self) -> None:
        condition = str(_ci_job()["if"])
        assert "github.event_name != 'pull_request'" in condition
        assert "inputs.backend-scaffold" in condition

    def test_ci_yml_passes_the_flag_the_script_emits(self) -> None:
        call = yaml.safe_load(_CI_ENTRY.read_text(encoding="utf-8"))["jobs"]["shared-backend"]
        assert "needs.changes.outputs.backend_scaffold" in call["with"]["backend-scaffold"]

    def test_the_input_defaults_to_running(self) -> None:
        on = yaml.safe_load(_CI_WORKFLOW.read_text(encoding="utf-8"))[True]
        assert on["workflow_call"]["inputs"]["backend-scaffold"]["default"] is True

    def test_a_weekly_schedule_and_the_nightly_run_it(self) -> None:
        on = yaml.safe_load(_CI_WORKFLOW.read_text(encoding="utf-8"))[True]
        nightly = yaml.safe_load((_CI_ENTRY.parent / "nightly.yml").read_text(encoding="utf-8"))["jobs"]["shared-backend"]
        assert "with" not in nightly, "the input defaults to running it"
        [entry] = on["schedule"]
        assert len(entry["cron"].split()) == 5 and entry["cron"].split()[4] != "*", "must run on one day a week"

    def test_the_checkout_keeps_no_credentials(self) -> None:
        [checkout] = [step for step in _ci_job()["steps"] if str(step.get("uses", "")).startswith("actions/checkout@")]
        assert checkout["with"]["persist-credentials"] is False

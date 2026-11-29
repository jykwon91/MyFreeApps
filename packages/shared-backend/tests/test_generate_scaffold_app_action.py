"""The CI jobs that generate a throwaway app share one composite action, and its pins match uv.lock.

web-scaffold (ci-shared-frontend.yml) and backend-scaffold (ci-shared-backend.yml) both generate
apps/<slug> from infra/templates/scaffold/ before testing it. The generation lives in
.github/actions/generate-scaffold-app so the two can't drift. It pip-installs jinja2 and pyyaml,
which new_app needs and which Dependabot doesn't see in an action file, so these tests hold the
pins to the versions packages/shared-backend/uv.lock resolves: a lock bump fails here first.
"""

from __future__ import annotations

import re
import tomllib
from pathlib import Path
from typing import Any

import pytest
import yaml

_REPO_ROOT = Path(__file__).resolve().parents[3]
_ACTION_DIR = _REPO_ROOT / ".github" / "actions" / "generate-scaffold-app"
_ACTION = _ACTION_DIR / "action.yml"
_USES = "./.github/actions/generate-scaffold-app"
_CALLERS = {
    "ci-shared-frontend.yml": "web-scaffold",
    "ci-shared-backend.yml": "backend-scaffold",
}
_PIN = re.compile(r"\b([A-Za-z0-9][A-Za-z0-9._-]*)==([\w.]+)")
_GENERATOR = "python -m platform_shared.infra.new_app"


def _action() -> dict[str, Any]:
    return yaml.safe_load(_ACTION.read_text(encoding="utf-8"))


def _steps(action: dict[str, Any]) -> list[dict[str, Any]]:
    return action["runs"]["steps"]


def _generate_script() -> str:
    [script] = [step["run"] for step in _steps(_action()) if _GENERATOR in step.get("run", "")]
    return script


def _locked_versions() -> dict[str, str]:
    lock = tomllib.loads((_REPO_ROOT / "packages" / "shared-backend" / "uv.lock").read_text(encoding="utf-8"))
    return {package["name"].lower(): package["version"] for package in lock["package"] if "version" in package}


def _installed_pins() -> dict[str, str]:
    [line] = [line for line in _generate_script().splitlines() if "pip install" in line]
    return {name.lower(): version for name, version in _PIN.findall(line)}


def test_the_action_is_a_composite_action_that_generates_the_app() -> None:
    action = _action()
    assert action["runs"]["using"] == "composite"
    assert action["inputs"]["slug"]["required"] is True
    script = _generate_script()
    assert '"$SLUG"' in script
    for flag in ("--skip-render", "--skip-uv", "--skip-npm"):
        assert flag in script, f"{flag}: each caller installs what it tests, and the app's CI files aren't under test"
    assert all(step["shell"] == "bash" for step in _steps(_action()) if "run" in step)


def test_the_action_installs_what_new_app_imports() -> None:
    assert set(_installed_pins()) == {"jinja2", "pyyaml"}


@pytest.mark.parametrize("package", ["jinja2", "pyyaml"])
def test_each_pin_is_the_version_uv_lock_resolves(package: str) -> None:
    locked = _locked_versions()[package]
    assert _installed_pins()[package] == locked, (
        f"{_ACTION.relative_to(_REPO_ROOT)} installs {package}=={_installed_pins()[package]} but "
        f"packages/shared-backend/uv.lock resolves {locked}. Move the pin with the lock."
    )


@pytest.mark.parametrize(("workflow", "job"), sorted(_CALLERS.items()))
def test_each_scaffold_job_generates_its_app_with_the_action(workflow: str, job: str) -> None:
    text = (_REPO_ROOT / ".github" / "workflows" / workflow).read_text(encoding="utf-8")
    steps = yaml.safe_load(text)["jobs"][job]["steps"]
    assert [step for step in steps if step.get("uses") == _USES], f"{workflow}:{job} doesn't use {_USES}"
    assert _GENERATOR not in text, f"{workflow} runs new_app itself; generate through {_USES} so the two stay in step"


def test_every_action_the_action_uses_is_pinned_to_a_commit() -> None:
    uses = [step["uses"] for step in _steps(_action()) if "uses" in step]
    assert uses, "the action sets up Python itself, so its callers don't"
    for reference in uses:
        assert re.fullmatch(r"[\w.-]+/[\w.-]+@[0-9a-f]{40}", reference), f"{reference} must be pinned to a full commit SHA"


def test_dependabot_reads_the_actions_own_uses_lines() -> None:
    """The github-actions ecosystem at "/" reads .github/workflows only, so the action's pinned
    setup-python would stop moving with the workflows' copies."""
    config = yaml.safe_load((_REPO_ROOT / ".github" / "dependabot.yml").read_text(encoding="utf-8"))
    [entry] = [update for update in config["updates"] if update["package-ecosystem"] == "github-actions"]
    assert "/" in entry["directories"]
    assert f"/{_ACTION_DIR.relative_to(_REPO_ROOT).as_posix()}" in entry["directories"]

"""CI concurrency and sharding rules that a green run can't show are broken.

* A push to main must never cancel another: deploys follow a successful CI run, and GitHub
  cancels both a running run (``cancel-in-progress``) and a *pending* one when a newer run
  joins the same group. Only a per-commit group on pushes stops the second. The event is in the
  group too: nightly.yml calls the same workflows, and must not hold up a push run's deploy.
* Every job that runs on a runner sets ``timeout-minutes``: the 6 hour default lets one hung
  deploy hold its serialised deploy group and block every later deploy.
* A sharded Playwright or Vitest job must split by the size of its own matrix, or specs
  silently stop running.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
import yaml

WORKFLOWS_DIR = Path(__file__).resolve().parents[3] / ".github" / "workflows"
PER_COMMIT_GROUP = "${{ github.event_name == 'pull_request' && github.ref || format('{0}-{1}', github.event_name, github.sha) }}"
CANCEL_PRS_ONLY = "${{ github.event_name == 'pull_request' }}"
JOB_TOTAL = "${{ matrix.shard }}/${{ strategy.job-total }}"


def _load(path: Path) -> dict[Any, Any]:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def _pushes_to_main(workflow: dict[Any, Any]) -> bool:
    # YAML 1.1 reads the `on:` key as the boolean True.
    triggers = workflow.get("on", workflow.get(True)) or {}
    return isinstance(triggers, dict) and "main" in (triggers.get("push") or {}).get("branches", [])


MAIN_PUSH_WORKFLOWS = sorted(
    path for path in WORKFLOWS_DIR.glob("*.yml") if _pushes_to_main(_load(path)) and "concurrency" in _load(path)
)


def test_the_app_workflows_are_covered() -> None:
    names = {path.name for path in MAIN_PUSH_WORKFLOWS}
    assert {"ci-mybookkeeper.yml", "ci-mygamingassistant.yml", "ci-mobile-myquicklist.yml"} <= names


@pytest.mark.parametrize("path", MAIN_PUSH_WORKFLOWS, ids=lambda p: p.name)
def test_a_newer_push_to_main_never_cancels_an_older_run(path: Path) -> None:
    concurrency = _load(path)["concurrency"]
    assert concurrency["group"].endswith(f"-{PER_COMMIT_GROUP}")
    assert concurrency["cancel-in-progress"] in (False, CANCEL_PRS_ONLY)


@pytest.mark.parametrize(
    "path",
    [p for p in sorted(WORKFLOWS_DIR.glob("*.yml")) if "workflow_call" in (_load(p).get(True) or {}) and "concurrency" in _load(p)],
    ids=lambda p: p.name,
)
def test_a_workflow_the_nightly_calls_has_a_group_per_event(path: Path) -> None:
    assert _load(path)["concurrency"]["group"].endswith(f"-{PER_COMMIT_GROUP}")


def _sharded_commands() -> list[tuple[str, str]]:
    found = []
    for path in sorted(WORKFLOWS_DIR.glob("*.yml")):
        for job_id, job in _load(path)["jobs"].items():
            shards = job.get("strategy", {}).get("matrix", {}).get("shard")
            for step in job.get("steps", []):
                command = step.get("run", "")
                if "--shard=" in command:
                    assert shards == list(range(1, len(shards) + 1)), f"{path.name}:{job_id}"
                    found.append((f"{path.name}:{job_id}", command))
    return found


def test_every_sharded_job_splits_by_the_size_of_its_matrix() -> None:
    commands = _sharded_commands()
    assert commands
    wrong = [where for where, command in commands if f"--shard={JOB_TOTAL}" not in command]
    assert wrong == []


def _runner_jobs() -> list[tuple[str, dict[Any, Any]]]:
    return [
        (f"{path.name}:{job_id}", job)
        for path in sorted(WORKFLOWS_DIR.glob("*.yml"))
        for job_id, job in _load(path)["jobs"].items()
        if "runs-on" in job
    ]


def _has_timeout(job: dict[Any, Any]) -> bool:
    timeout = job.get("timeout-minutes")
    return isinstance(timeout, int) or (isinstance(timeout, str) and timeout.startswith("${{"))


@pytest.mark.parametrize(("name", "job"), _runner_jobs(), ids=lambda v: v if isinstance(v, str) else "")
def test_every_runner_job_has_a_timeout(name: str, job: dict[Any, Any]) -> None:
    assert _has_timeout(job), f"{name}: set timeout-minutes"


def test_a_timeout_expression_counts_and_a_missing_one_does_not() -> None:
    assert _has_timeout({"timeout-minutes": "${{ inputs.minutes }}"})
    assert _has_timeout({"timeout-minutes": 5})
    assert not _has_timeout({})
    assert not _has_timeout({"timeout-minutes": "soon"})

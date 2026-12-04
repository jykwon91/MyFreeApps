"""scripts/agent/deploy_chains.py against PyYAML's reading of the repo's real workflows."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "agent"))

from deploy_chains import WorkflowError, chained_after, expected_deploys, runs_on_push_to_main, workflow_name  # noqa: E402

WORKFLOWS = {path.name: path.read_text(encoding="utf-8") for path in sorted((ROOT / ".github" / "workflows").glob("*.yml"))}
DEPLOYS = [name for name in WORKFLOWS if name.startswith("deploy-")]


def triggers(name: str) -> dict:
    parsed = yaml.safe_load(WORKFLOWS[name])
    # YAML 1.1 reads the key `on` as true.
    on = parsed.get("on", parsed.get(True))
    return on if isinstance(on, dict) else {}


@pytest.mark.parametrize("name", WORKFLOWS)
def test_reads_the_name_and_chain_of_every_workflow_as_yaml_does(name: str) -> None:
    assert workflow_name(name, WORKFLOWS[name]) == yaml.safe_load(WORKFLOWS[name])["name"]
    assert chained_after(WORKFLOWS[name]) == (triggers(name).get("workflow_run") or {}).get("workflows", [])


@pytest.mark.parametrize("deploy", DEPLOYS)
def test_reads_the_push_paths_of_every_deploying_ci_as_yaml_does(deploy: str) -> None:
    for ci_name in chained_after(WORKFLOWS[deploy]):
        (ci,) = [name for name, text in WORKFLOWS.items() if workflow_name(name, text) == ci_name]
        paths = triggers(ci)["push"]["paths"]
        for pattern in paths:
            if pattern.startswith("!"):
                continue
            sample = pattern.replace("**", "dir/file").replace("*", "file")
            assert runs_on_push_to_main(WORKFLOWS[ci], [sample]) is True, sample
        assert runs_on_push_to_main(WORKFLOWS[ci], ["unrelated.txt"]) is False


@pytest.mark.parametrize("name", WORKFLOWS)
def test_judges_every_workflows_push_to_main_without_complaint(name: str) -> None:
    parsed = yaml.safe_load(WORKFLOWS[name])
    on = parsed.get("on", parsed.get(True))
    push = isinstance(on, dict) and "push" in on
    filtered = push and "paths" in (on["push"] or {})
    if not filtered:
        assert runs_on_push_to_main(WORKFLOWS[name], ["unrelated.txt"]) is push


@pytest.mark.parametrize(
    ("message", "skipped"),
    [
        ("fix: x\n\n\nskip-checks: true", True),
        ("fix: x\n\nskip-checks:true\nCo-authored-by: a <a@b.c>\n", True),
        ("fix: x\n\nskip-checks: true is a trailer\n\nMore text.", False),
        ("fix: x\n\nskip-checks: false", False),
    ],
)
def test_the_skip_checks_trailer_expects_nothing(message: str, skipped: bool) -> None:
    chains = expected_deploys(WORKFLOWS, ["apps/mygamingassistant/x.py"], message)
    assert (chains == []) is skipped


@pytest.mark.parametrize("deploy", DEPLOYS)
def test_every_deploy_logs_the_commit_it_ships_where_wait_runs_reads_it(deploy: str) -> None:
    """wait_runs.py learns what a run shipped from the DEPLOY_SHA its server step prints."""
    steps = yaml.safe_load(WORKFLOWS[deploy])["jobs"]["deploy"]["steps"]
    shas = [step["env"]["DEPLOY_SHA"] for step in steps if "DEPLOY_SHA" in step.get("env", {})]
    assert shas == ["${{ steps.gate.outputs.sha }}"]


def test_an_app_change_expects_that_apps_deploy_only() -> None:
    chains = expected_deploys(WORKFLOWS, ["apps/mygamingassistant/frontend/src/main.tsx"], "fix: x")
    assert [chain.deploy_file for chain in chains] == ["deploy-mygamingassistant.yml"]


def test_a_shared_package_change_expects_every_automatic_app_deploy() -> None:
    chains = expected_deploys(WORKFLOWS, ["packages/shared-backend/x.py"], "fix: x")
    automatic = [name for name in DEPLOYS if "workflow_run" in triggers(name) and name != "deploy-landing.yml"]
    assert [chain.deploy_file for chain in chains] == automatic


@pytest.mark.parametrize(
    "push",
    ["    paths-ignore:\n      - 'docs/**'\n", "    branches: ['**']\n", "    tags: ['v*']\n"],
)
def test_a_push_trigger_it_cannot_judge_is_an_error(push: str) -> None:
    with pytest.raises(WorkflowError):
        runs_on_push_to_main(f"name: x\non:\n  push:\n{push}", ["a"])


def test_a_workflow_without_a_name_goes_by_its_path() -> None:
    unnamed = {"other.yml": "on: pull_request\n"}
    chains = expected_deploys({**WORKFLOWS, **unnamed}, ["apps/mygamingassistant/x.py"], "fix: x")
    assert [chain.deploy_file for chain in chains] == ["deploy-mygamingassistant.yml"]


def test_finding_no_deploy_workflow_at_all_is_an_error() -> None:
    with pytest.raises(WorkflowError):
        expected_deploys({}, ["a"], "fix: x")

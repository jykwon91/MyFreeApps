"""The nightly full run on main (.github/workflows/nightly.yml and .github/scripts/nightly_tests.py)."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import nightly_tests as nightly
import pytest
import yaml

_WORKFLOWS = Path(__file__).resolve().parents[3] / ".github" / "workflows"
_CI = yaml.safe_load((_WORKFLOWS / "ci.yml").read_text(encoding="utf-8"))["jobs"]
_NIGHTLY = yaml.safe_load((_WORKFLOWS / "nightly.yml").read_text(encoding="utf-8"))
_JOBS = _NIGHTLY["jobs"]
_SUITES = {name: job for name, job in _JOBS.items() if "uses" in job}
_SHA = "a" * 40


class World:
    """Stands in for gh."""

    def __init__(self) -> None:
        self.good_nights: list[str] = []
        self.open_issues: list[int] = []
        self.writes: list[list[str]] = []
        self.main_head = _SHA

    def run(self, command: list[str], **_: object) -> subprocess.CompletedProcess[str]:
        out = ""
        if command[1:3] == ["run", "list"]:
            out = json.dumps([{"headSha": sha} for sha in self.good_nights])
        elif command[1:3] == ["api", "repos/o/r/commits/main"]:
            out = f"{self.main_head}\n"
        elif command[1:3] == ["issue", "list"]:
            out = json.dumps([{"number": n} for n in self.open_issues])
        else:
            self.writes.append(command[1:])
        return subprocess.CompletedProcess(command, 0, out, "")


@pytest.fixture
def world(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> World:
    made = World()
    monkeypatch.setattr(subprocess, "run", made.run)
    for name, value in {
        "GITHUB_SERVER_URL": "https://github.com", "GITHUB_REPOSITORY": "o/r", "GITHUB_REPOSITORY_OWNER": "o",
        "GITHUB_RUN_ID": "1", "GITHUB_SHA": _SHA, "GITHUB_REF": "refs/heads/main", "GITHUB_EVENT_NAME": "schedule",
        "GITHUB_OUTPUT": str(tmp_path / "out"),
    }.items():
        monkeypatch.setenv(name, value)
    return made


class TestPlan:
    @pytest.mark.parametrize(("event", "good_nights", "run"), [
        ("schedule", [_SHA], "false"),
        ("schedule", ["b" * 40], "true"),
        ("schedule", [], "true"),
        ("workflow_dispatch", [_SHA], "true"),
    ])
    def test_only_an_unchanged_main_is_skipped(
        self, world: World, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, event: str, good_nights: list[str], run: str,
    ) -> None:
        monkeypatch.setenv("GITHUB_EVENT_NAME", event)
        world.good_nights = good_nights
        assert nightly.plan() == 0
        assert (tmp_path / "out").read_text() == f"run={run}\n"


def _needs(monkeypatch: pytest.MonkeyPatch, *, plan: str = "success", run: str = "true", **results: str) -> None:
    needs = {"plan": {"result": plan, "outputs": {"run": run} if run else {}}}
    monkeypatch.setenv("NEEDS", json.dumps(needs | {job: {"result": result, "outputs": {}} for job, result in results.items()}))


class TestReport:
    def test_a_good_night_opens_nothing(self, world: World, monkeypatch: pytest.MonkeyPatch) -> None:
        _needs(monkeypatch, landing="success")
        assert nightly.report() == 0
        assert world.writes == []

    @pytest.mark.parametrize("result", ["failure", "cancelled", "skipped"])
    def test_a_suite_that_did_not_pass_opens_an_issue_for_the_owner(self, world: World, monkeypatch: pytest.MonkeyPatch, result: str) -> None:
        _needs(monkeypatch, landing=result, myrecipes="success")
        assert nightly.report() == 1
        [_label, create] = world.writes
        assert create[:2] == ["issue", "create"]
        assert create[create.index("--assignee") + 1] == "o"
        body = create[create.index("--body") + 1]
        assert f"landing: {result}" in body and "myrecipes" not in body

    def test_a_broken_plan_is_a_failure(self, world: World, monkeypatch: pytest.MonkeyPatch) -> None:
        _needs(monkeypatch, plan="failure", run="", landing="success")
        assert nightly.report() == 1
        assert world.writes

    def test_the_next_good_night_closes_the_issue(self, world: World, monkeypatch: pytest.MonkeyPatch) -> None:
        world.open_issues = [9]
        _needs(monkeypatch, landing="success")
        assert nightly.report() == 0
        [close] = world.writes
        assert close[:3] == ["issue", "close", "9"]

    def test_rerunning_an_old_night_does_not_close_a_newer_failure(self, world: World, monkeypatch: pytest.MonkeyPatch) -> None:
        world.open_issues, world.main_head = [9], "b" * 40
        _needs(monkeypatch, landing="success")
        assert nightly.report() == 0
        assert world.writes == []

    def test_a_skipped_night_says_nothing(self, world: World, monkeypatch: pytest.MonkeyPatch) -> None:
        world.open_issues = [9]
        _needs(monkeypatch, run="false", landing="skipped")
        assert nightly.report() == 0
        assert world.writes == []

    def test_a_run_on_a_branch_fails_without_touching_the_issue(self, world: World, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("GITHUB_REF", "refs/heads/feature/x")
        _needs(monkeypatch, landing="failure")
        assert nightly.report() == 1
        assert world.writes == []


class TestWorkflow:
    def test_it_runs_every_suite_a_pull_request_can(self) -> None:
        """A suite missing here is tested on pull requests only, so nothing finds what two of them break together."""
        # CodeQL scans main on its own schedule.
        assert {job["uses"] for job in _SUITES.values()} == {
            job["uses"] for name, job in _CI.items() if "uses" in job and name != "codeql"
        }

    def test_a_suite_is_skipped_only_when_the_plan_says_so(self) -> None:
        for name, job in _SUITES.items():
            assert job["needs"] == "plan", name
            assert job["if"] == "${{ !cancelled() && needs.plan.outputs.run != 'false' }}", name

    def test_the_report_waits_for_every_job_and_may_write_the_issue(self) -> None:
        report = _JOBS["report"]
        assert set(report["needs"]) == set(_JOBS) - {"report"}
        assert report["if"] == "${{ always() }}"
        assert report["permissions"]["issues"] == "write"

    def test_it_is_scheduled_nightly_and_never_runs_for_a_pull_request(self) -> None:
        triggers = _NIGHTLY[True]
        assert set(triggers) == {"schedule", "workflow_dispatch"}
        [entry] = triggers["schedule"]
        assert entry["cron"].split()[2:] == ["*", "*", "*"]


class TestMyGamingAssistantBrowserSuite:
    """A pull request runs part of the suite, so the nightly run must run all of it."""

    _LAYOUT = yaml.safe_load((_WORKFLOWS / "ci-mygamingassistant.yml").read_text(encoding="utf-8"))["jobs"]

    def test_the_nightly_asks_for_the_whole_suite_and_pull_requests_do_not(self) -> None:
        assert _SUITES["mygamingassistant"]["with"] == {"full-layout": True}
        assert "with" not in _CI["mygamingassistant"]

    def test_exactly_one_of_the_two_jobs_runs(self) -> None:
        assert self._LAYOUT["frontend-layout-e2e"]["if"] == "${{ github.event_name != 'push' && inputs.full-layout }}"
        assert self._LAYOUT["frontend-layout-pr"]["if"] == "${{ github.event_name != 'push' && !inputs.full-layout }}"

    def test_a_pull_request_runs_the_specs_it_touches_and_the_serve_only_ones(self) -> None:
        job = self._LAYOUT["frontend-layout-pr"]
        commands = "\n".join(step.get("run", "") for step in job["steps"])
        assert "playwright.layout.pr.config.ts" in commands
        assert "playwright.layout.config.ts --only-changed=HEAD^1" in commands
        assert "playwright.layout.serve-only.config.ts" in commands
        assert job["steps"][0]["with"]["fetch-depth"] == 2

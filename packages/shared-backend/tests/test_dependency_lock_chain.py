"""Repo-wide guards for the Python dependency chain and Dependabot auto-merge.

Every Python backend keeps a three-file chain:

    pyproject.toml --(uv lock)--> uv.lock --(uv export)--> requirements.txt

Each app's CI checks the first link (`backend-deps-resolve`), but those app
workflows are path-filtered, so they cannot be REQUIRED status checks, and a
non-required red check does not stop a merge. #1299 and #1308 (Dependabot) both
merged with a stale or unsatisfiable uv.lock and broke main that way. This suite
runs inside `shared-backend-tests`, which is required and never path-filtered,
so a broken chain in ANY app now blocks every merge, Dependabot's included.

Projects are discovered by glob, so a new app is covered without edits here.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tomllib
from pathlib import Path
from typing import Any

import pytest
import yaml

# tests/ -> shared-backend/ -> packages/ -> repo root
_REPO_ROOT = Path(__file__).resolve().parents[3]

_UV_PROJECTS: list[Path] = sorted(
    p.parent
    for p in [
        *_REPO_ROOT.glob("apps/*/backend/uv.lock"),
        *_REPO_ROOT.glob("packages/*/uv.lock"),
    ]
)
_EXPORTED_PROJECTS: list[Path] = [
    p for p in _UV_PROJECTS if (p / "requirements.txt").is_file()
]

_FIX_HINT = (
    "Fix: in {project}, run `uv lock` (use `uv lock --upgrade-package <name>` "
    "to move a single dependency; never a blanket `--upgrade`), then "
    "`uv export --format requirements-txt --no-hashes --no-emit-project "
    "--output-file requirements.txt`, and commit pyproject.toml + uv.lock + "
    "requirements.txt together."
)

_PIN = re.compile(r"^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?==([^\s;\\]+)")


def _rel(path: Path) -> str:
    return path.relative_to(_REPO_ROOT).as_posix()


def _normalize(name: str) -> str:
    """PEP 503 name normalization, as used by uv.lock."""
    return re.sub(r"[-_.]+", "-", name).lower()


def _requirements_pins(requirements: Path) -> dict[str, str]:
    pins: dict[str, str] = {}
    for line in requirements.read_text(encoding="utf-8").splitlines():
        match = _PIN.match(line.strip())
        if match:
            pins[_normalize(match.group(1))] = match.group(2)
    return pins


def _locked_versions(lock: Path) -> dict[str, str]:
    data: dict[str, Any] = tomllib.loads(lock.read_text(encoding="utf-8"))
    return {
        _normalize(pkg["name"]): pkg["version"]
        for pkg in data["package"]
        if "version" in pkg
    }


def test_projects_discovered() -> None:
    # Guards the globs themselves: if the layout moves, fail rather than
    # silently parametrizing over nothing.
    assert _REPO_ROOT / "apps" / "myrecipes" / "backend" in _UV_PROJECTS
    assert _REPO_ROOT / "packages" / "shared-backend" in _UV_PROJECTS


@pytest.mark.parametrize("project", _UV_PROJECTS, ids=_rel)
def test_uv_lock_satisfies_pyproject(project: Path) -> None:
    uv = shutil.which("uv")
    if uv is None:
        # CI installs uv for this suite (ci-shared-backend.yml), so a missing
        # binary there is a broken workflow, not a reason to pass.
        if os.environ.get("CI"):
            pytest.fail("uv is not on PATH in CI; ci-shared-backend.yml must install it.")
        pytest.skip("uv not installed locally")
    result = subprocess.run(
        [uv, "lock", "--check"],
        cwd=project,
        capture_output=True,
        text=True,
        timeout=180,
        check=False,
    )
    assert result.returncode == 0, (
        f"{_rel(project)}/uv.lock does not satisfy its pyproject.toml "
        f"(`uv lock --check` exit {result.returncode}):\n{result.stderr.strip()}\n\n"
        + _FIX_HINT.format(project=_rel(project))
    )


@pytest.mark.parametrize("project", _EXPORTED_PROJECTS, ids=_rel)
def test_requirements_txt_matches_uv_lock(project: Path) -> None:
    # The backend image installs requirements.txt, not uv.lock, so a drift here
    # ships versions CI never resolved, or fails `pip install` outright.
    # #1308 left requirements.txt pinning sqlalchemy 2.0.54 and pwdlib 0.3.1
    # against a lock holding 2.0.52 and a fastapi-users that requires pwdlib
    # 0.3.0.
    locked = _locked_versions(project / "uv.lock")
    mismatches = [
        f"  {name}: requirements.txt=={pinned}, uv.lock=={locked.get(name, '<absent>')}"
        for name, pinned in sorted(_requirements_pins(project / "requirements.txt").items())
        if locked.get(name) != pinned
    ]
    assert not mismatches, (
        f"{_rel(project)}/requirements.txt disagrees with uv.lock:\n"
        + "\n".join(mismatches)
        + "\n\n"
        + _FIX_HINT.format(project=_rel(project))
    )


_WORKFLOWS = _REPO_ROOT / ".github" / "workflows"
_ELIGIBLE = "Eligible for auto-merge"


def _workflow(name: str) -> dict[str, Any]:
    return yaml.safe_load((_WORKFLOWS / name).read_text(encoding="utf-8"))


def _step(steps: list[dict[str, Any]], name_prefix: str) -> dict[str, Any]:
    names = [step.get("name", "") for step in steps]
    matches = [step for step in steps if step.get("name", "").startswith(name_prefix)]
    assert len(matches) == 1, f"expected exactly one step named {name_prefix!r}, got {names}"
    return matches[0]


class TestDependabotAutoMergeGate:
    """Native auto-merge only waits for REQUIRED contexts, which cannot include
    the path-filtered app workflows. dependabot-auto-merge.yml therefore decides
    whether a commit may merge by itself, and dependabot-approve.yml verifies the
    whole head commit and binds its approval to it."""

    _FILE = "dependabot-auto-merge.yml"

    def _steps(self) -> list[dict[str, Any]]:
        return _workflow(self._FILE)["jobs"]["auto-merge"]["steps"]

    def test_runs_on_a_trigger_github_does_not_block(self) -> None:
        # GitHub blocks pull_request_target by default in public repositories.
        # YAML 1.1 reads the bare `on` key as True.
        assert _workflow(self._FILE)[True] == "pull_request"

    @pytest.mark.parametrize("file", [_FILE, "dependabot-approve.yml"])
    def test_no_action_runs_with_a_write_token(self, file: str) -> None:
        # A pull_request workflow comes from the PR branch, so a Dependabot bump of an action
        # used there runs before anyone has reviewed it. The workflow_run one has a write token
        # whoever opened the PR, and must not run or check out anything.
        workflow = _workflow(file)
        for name, job in workflow["jobs"].items():
            permissions = job.get("permissions", workflow["permissions"])
            if "write" in permissions.values():
                used = [step["uses"] for step in job["steps"] if "uses" in step]
                assert not used, f"job {name!r} has a write token and runs {used}"

    def test_the_eligible_step_is_last_and_excludes_majors_and_human_commits(self) -> None:
        steps = self._steps()
        assert steps[-1]["name"] == _ELIGIBLE, "a step that fails before it must keep the commit from being approved"
        condition = steps[-1]["if"]
        assert condition == (
            "${{ needs.metadata.outputs.update-type != 'version-update:semver-major' && steps.authors.outputs.safe == 'true' }}"
        )

    def test_auto_merge_is_revoked_first_on_every_commit(self) -> None:
        # Left on for a major or a human's commit, it would merge that on the owner's approval.
        first = self._steps()[0]
        assert first is _step([first], "Revoke auto-merge")
        assert "if" not in first

    def test_nothing_waits_for_other_checks(self) -> None:
        for file in (self._FILE, "dependabot-approve.yml"):
            assert "sleep" not in (_WORKFLOWS / file).read_text(encoding="utf-8")


_GH = """#!/usr/bin/env python3
import json, os, subprocess, sys
args = sys.argv[1:]
with open(os.environ["GH_LOG"], "a") as log:
    log.write(" ".join(args) + "\\n")
if args[0] == "pr" or "POST" in args:
    sys.exit(0)
path = next(a for a in args if a.startswith("repos/"))
world = json.loads(os.environ["GH_WORLD"])
answers = {"/jobs": "jobs", "/pulls": "pulls", "/pulls/7": "pull", "/reviews": "reviews"}
answer = json.dumps(world[next((key for end, key in answers.items() if path.endswith(end)), "runs")])
if "--jq" in args:
    answer = subprocess.run(["jq", "-r", args[args.index("--jq") + 1]], input=answer, capture_output=True, text=True, check=True).stdout
print(answer)
"""


@pytest.mark.skipif(shutil.which("jq") is None and "CI" not in os.environ, reason="needs jq")
class TestDependabotApprove:
    """Runs dependabot-approve.yml's own shell against a stand-in for gh."""

    _FILE = "dependabot-approve.yml"
    _SHA = "a" * 40

    def _job(self) -> dict[str, Any]:
        return _workflow(self._FILE)["jobs"]["approve"]

    @staticmethod
    def _run(name: str, conclusion: str | None = "success", run_id: int = 1) -> dict[str, Any]:
        path = f".github/workflows/{name}.yml"
        return {
            "id": run_id, "run_attempt": 1, "head_repository": {"full_name": "o/r"}, "workflow_id": path, "path": path, "conclusion": conclusion,
            "status": "completed" if conclusion else "in_progress",
        }

    def _world(self) -> dict[str, Any]:
        runs = [self._run("ci"), self._run("dependabot-auto-merge", run_id=5), self._run("dependabot-relock", "skipped"), self._run("mobile-sync")]
        return {
            "pulls": [{"number": 7, "user": {"login": "dependabot[bot]"}, "head": {"sha": self._SHA}}],
            "pull": {"merged": False},
            "reviews": [],
            "runs": {"total_count": len(runs), "workflow_runs": runs},
            "jobs": {"jobs": [{"steps": [{"name": "Hold majors", "conclusion": "skipped"}, {"name": _ELIGIBLE, "conclusion": "success"}]}]},
        }

    def _execute(self, tmp_path: Path, world: dict[str, Any]) -> tuple[int, list[str]]:
        """Run the job's steps as Actions would; returns the exit code and the writes made."""
        bin_dir = tmp_path / "bin"
        bin_dir.mkdir()
        (bin_dir / "gh").write_text(_GH, encoding="utf-8")
        (bin_dir / "gh").chmod(0o755)
        output, log = tmp_path / "output", tmp_path / "log"
        output.touch()
        log.touch()
        env = {
            **os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}", "GITHUB_OUTPUT": str(output),
            "GH_LOG": str(log), "GH_WORLD": json.dumps(world), "REPO": "o/r", "OWNER": "o", "HEAD_SHA": self._SHA,
            "HEAD_BRANCH": "dependabot/npm/x", "DONE_ID": "3", "DONE_ATTEMPT": "1",
        }
        code = 0
        for step in self._job()["steps"]:
            outputs = dict(line.split("=", 1) for line in output.read_text().splitlines())
            wanted = {
                None: True,
                "${{ steps.pr.outputs.number != '' }}": outputs.get("number", "") != "",
                "${{ steps.green.outputs.ok == 'true' }}": outputs.get("ok") == "true",
            }[step.get("if")]
            if not wanted:
                continue
            env["PR_NUMBER"] = outputs.get("number", "")
            code = subprocess.run(["bash", "-c", step["run"]], env=env, check=False, capture_output=True).returncode
            if code:
                break
        return code, [line for line in log.read_text().splitlines() if "POST" in line or line.startswith("pr ")]

    def test_a_green_eligible_commit_is_approved_and_merged_at_that_commit(self, tmp_path: Path) -> None:
        code, writes = self._execute(tmp_path, self._world())
        assert code == 0
        # Auto-merge first: GitHub refuses to enable it on a PR an approval has made mergeable.
        [merge, approve] = writes
        assert "repos/o/r/pulls/7/reviews" in approve and f"commit_id={self._SHA}" in approve and "event=APPROVE" in approve
        assert merge == f"pr merge --auto --squash --match-head-commit {self._SHA} --repo o/r 7"

    @pytest.mark.parametrize("conclusion", ["failure", "cancelled", "timed_out", "action_required", "startup_failure", "stale", None])
    @pytest.mark.parametrize("name", ["ci", "mobile-sync", "a-workflow-added-later"])
    def test_any_run_that_is_not_green_stops_it(self, tmp_path: Path, name: str, conclusion: str | None) -> None:
        world = self._world()
        world["runs"]["workflow_runs"].append(self._run(name, conclusion, run_id=99))
        assert self._execute(tmp_path, world) == (0, [])

    @pytest.mark.parametrize("name", ["ci", "dependabot-auto-merge"])
    @pytest.mark.parametrize("conclusion", ["absent", "skipped"])
    def test_ci_and_the_eligibility_run_must_have_succeeded(self, tmp_path: Path, name: str, conclusion: str) -> None:
        world = self._world()
        kept = [run for run in world["runs"]["workflow_runs"] if not run["path"].endswith(f"/{name}.yml")]
        world["runs"]["workflow_runs"] = kept if conclusion == "absent" else [*kept, self._run(name, conclusion, run_id=5)]
        assert self._execute(tmp_path, world) == (0, [])

    def test_a_failure_that_was_rerun_to_green_does_not_count(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"]["workflow_runs"].append(self._run("mobile-sync", "cancelled", run_id=0))
        assert len(self._execute(tmp_path, world)[1]) == 2

    def test_the_run_that_woke_it_counts_as_done_even_if_the_list_lags(self, tmp_path: Path) -> None:
        """It may be the last to finish, and then nothing looks again."""
        world = self._world()
        world["runs"]["workflow_runs"][0] |= {"id": 3, "status": "in_progress", "conclusion": None}
        assert len(self._execute(tmp_path, world)[1]) == 2

    def test_a_newer_attempt_of_that_run_does_not(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"]["workflow_runs"][0] |= {"id": 3, "run_attempt": 2, "status": "in_progress", "conclusion": None}
        assert self._execute(tmp_path, world) == (0, [])

    def test_a_forks_runs_on_the_same_commit_are_ignored(self, tmp_path: Path) -> None:
        fork = {"head_repository": {"full_name": "x/r"}}
        world = self._world()
        world["runs"]["workflow_runs"].append(self._run("dependabot-auto-merge", "skipped", run_id=99) | fork)
        assert len(self._execute(tmp_path, world)[1]) == 2

        only_the_fork = self._world()
        only_the_fork["runs"]["workflow_runs"][0] |= fork
        (tmp_path / "second").mkdir()
        assert self._execute(tmp_path / "second", only_the_fork) == (0, [])

    @pytest.mark.parametrize("change", [
        {"pull": {"merged": True}},
        {"reviews": [{"id": 1, "user": {"login": "github-actions[bot]"}, "state": "APPROVED", "commit_id": _SHA}]},
    ])
    def test_it_does_not_approve_a_merged_or_already_approved_commit(self, tmp_path: Path, change: dict[str, Any]) -> None:
        code, writes = self._execute(tmp_path, self._world() | change)
        assert code == 0
        assert [write.split()[0] for write in writes] == ["pr"]

    @pytest.mark.parametrize("review", [
        {"id": 1, "user": {"login": "github-actions[bot]"}, "state": "APPROVED", "commit_id": "b" * 40},
        {"id": 1, "user": {"login": "github-actions[bot]"}, "state": "DISMISSED", "commit_id": _SHA},
    ])
    def test_an_approval_of_another_commit_or_a_dismissed_one_does_not_count(self, tmp_path: Path, review: dict[str, Any]) -> None:
        assert len(self._execute(tmp_path, self._world() | {"reviews": [review]})[1]) == 2

    def test_a_major_or_a_human_commit_is_held(self, tmp_path: Path) -> None:
        world = self._world()
        world["jobs"]["jobs"][0]["steps"][-1]["conclusion"] = "skipped"
        assert self._execute(tmp_path, world) == (0, [])

    @pytest.mark.parametrize("pull", [
        {"number": 7, "user": {"login": "someone"}, "head": {"sha": _SHA}},
        {"number": 7, "user": {"login": "dependabot[bot]"}, "head": {"sha": "b" * 40}},
    ])
    def test_another_authors_pr_or_a_newer_push_is_left_alone(self, tmp_path: Path, pull: dict[str, Any]) -> None:
        assert self._execute(tmp_path, self._world() | {"pulls": [pull]}) == (0, [])

    def test_more_runs_than_one_page_is_refused(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"]["total_count"] = 101
        code, writes = self._execute(tmp_path, world)
        assert code == 1 and writes == []

    def test_every_pull_request_workflow_wakes_it(self) -> None:
        """A workflow missing here could finish last, and then nothing would approve the PR."""
        on = {path: _workflow(path.name) for path in _WORKFLOWS.glob("*.yml")}
        names = {
            workflow["name"] for workflow in on.values()
            if "pull_request" in ([workflow[True]] if isinstance(workflow[True], str) else workflow[True])
        }
        assert set(_workflow(self._FILE)[True]["workflow_run"]["workflows"]) == names

    def test_only_this_repositorys_dependabot_branches_reach_the_write_token(self) -> None:
        condition = self._job()["if"]
        assert "github.event.workflow_run.head_repository.full_name == github.repository" in condition
        assert "startsWith(github.event.workflow_run.head_branch, 'dependabot/')" in condition
        assert "||" not in condition

    def test_text_from_the_pr_never_reaches_the_shell_as_code(self) -> None:
        for step in self._job()["steps"]:
            assert "${{" not in step["run"], step["name"]


def test_relock_guard_validates_the_token() -> None:
    # An expired PAT previously surfaced only as checkout's cryptic
    # "could not read Username"; the guard must probe the API and fail loudly.
    workflow = yaml.safe_load(
        (_REPO_ROOT / ".github" / "workflows" / "dependabot-relock.yml").read_text(encoding="utf-8")
    )
    steps: list[dict[str, Any]] = workflow["jobs"]["relock"]["steps"]
    guard = next(step for step in steps if step.get("id") == "guard")
    assert steps.index(guard) == 0
    assert "https://api.github.com/repos/$REPO" in guard["run"]
    assert "exit 1" in guard["run"]


def test_shared_backend_tests_install_from_the_lock() -> None:
    # shared-backend-tests is required on every PR. An install that resolves
    # afresh lets any upstream release turn all of them red: opentelemetry-api
    # 1.46.0 (#3071) and SQLAlchemy 2.0.59 did, on the same day.
    workflow = yaml.safe_load(
        (_REPO_ROOT / ".github" / "workflows" / "ci-shared-backend.yml").read_text(encoding="utf-8")
    )
    steps = workflow["jobs"]["tests"]["steps"]
    caddy_install = [step for step in steps if step.get("name") == "Install Caddy"]
    # The Caddy binary comes from a release tarball, not a Python package, so it is
    # held to its own rule: pinned by version and checked against a SHA-512.
    assert len(caddy_install) == 1
    caddy_run = caddy_install[0]["run"]
    assert "releases/download/v" in caddy_run
    assert "sha512sum -c" in caddy_run
    commands = [
        line.strip()
        for step in steps
        if step.get("name") != "Install Caddy"
        for line in step.get("run", "").splitlines()
    ]
    assert commands == [
        # A system tool for tests/test_infra_backup.py; it resolves no Python package.
        "sudo apt-get update -qq && sudo apt-get install -y -qq rclone",
        "uv sync --locked --extra dev --python 3.12",
        "uv run --no-sync python -m pytest -q",
    ]


def test_dependabot_proposes_shared_backend_upgrades() -> None:
    # Nothing else moves the lock shared-backend-tests installs from.
    config = yaml.safe_load(
        (_REPO_ROOT / ".github" / "dependabot.yml").read_text(encoding="utf-8")
    )
    assert any(
        update["package-ecosystem"] == "pip"
        and update["directory"] == "/packages/shared-backend"
        for update in config["updates"]
    )

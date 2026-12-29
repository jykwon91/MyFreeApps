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
import sys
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


_REQUIREMENT = re.compile(r"\s*(#.*)?|-e \.\./\.\./\.\./packages/shared-backend|[A-Za-z0-9._-]+(\[[a-z0-9,_-]+\])?==[^\s;@]+( ; [^@#]+)?")


@pytest.mark.parametrize("project", _EXPORTED_PROJECTS, ids=_rel)
def test_requirements_txt_holds_only_pins(project: Path) -> None:
    """The image runs `pip install -r` on it, so an index option or a URL would install from there."""
    lines = (project / "requirements.txt").read_text(encoding="utf-8").splitlines()
    assert [line for line in lines if not _REQUIREMENT.fullmatch(line)] == []


@pytest.mark.parametrize("line", ["evil @ https://example.com/x.whl", "--extra-index-url https://example.com", "evil", "evil>=1", "-r other.txt", "-e ../elsewhere"])
def test_anything_but_a_pin_is_noticed(line: str) -> None:
    assert not _REQUIREMENT.fullmatch(line)


@pytest.mark.parametrize("project", _UV_PROJECTS, ids=_rel)
def test_uv_lock_takes_every_package_from_pypi_or_this_repository(project: Path) -> None:
    lock = (project / "uv.lock").read_text(encoding="utf-8")
    sources = set(re.findall(r"^source = \{ (.*) \}$", lock, re.MULTILINE))
    assert sources <= {'registry = "https://pypi.org/simple"', 'editable = "."', 'virtual = "."', 'editable = "../../../packages/shared-backend"'}
    assert set(re.findall(r"""url = "(https?://[^/"]+/)""", lock)) <= {"https://files.pythonhosted.org/"}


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

    def test_the_eligible_step_is_last_and_allows_only_patch_and_minor(self) -> None:
        steps = self._steps()
        assert steps[-1]["name"] == _ELIGIBLE, "a step that fails before it must keep the commit from being approved"
        # An allowlist: a type that couldn't be read is held, not taken for a small bump.
        assert steps[-1]["if"] == (
            "${{ steps.authors.outputs.safe == 'true' && contains(fromJSON("
            "'[\"version-update:semver-patch\", \"version-update:semver-minor\"]'), needs.metadata.outputs.update-type) }}"
        )

    def test_a_bump_it_cannot_read_is_said_to_be_held(self) -> None:
        condition = _step(self._steps(), "Hold an unrecognised bump")["if"]
        assert condition.startswith("${{ !contains(") and condition.count("version-update:semver-") == 3

    def test_auto_merge_is_revoked_on_every_commit_whatever_else_fails(self) -> None:
        # Left on for a major or a human's commit, it would merge that on the owner's approval.
        jobs = _workflow(self._FILE)["jobs"]
        assert "needs" not in jobs["revoke"]
        assert jobs["revoke"]["if"] == jobs["auto-merge"]["if"]
        [step] = jobs["revoke"]["steps"]
        assert "--disable-auto" in step["run"] and "if" not in step
        assert set(jobs["auto-merge"]["needs"]) == {"metadata", "revoke"}

    def test_nothing_waits_for_other_checks(self) -> None:
        for file in (self._FILE, "dependabot-approve.yml"):
            assert "sleep" not in (_WORKFLOWS / file).read_text(encoding="utf-8")


_GH = """#!/usr/bin/env python3
import json, os, sys
args = sys.argv[1:]
with open(os.environ["GH_LOG"], "a") as log:
    log.write(" ".join(args) + "\\n")
with open(os.environ["GH_WORLD"]) as f:
    world = json.load(f)
for words in world["fails"]:
    if words in " ".join(args):
        sys.exit(1)
if args[0] == "pr" or "PUT" in args:
    sys.exit(0)
if "POST" in args:
    print(json.dumps({"id": 77}))
    sys.exit(0)
path = args[-1]
if path.endswith("/pulls/7"):
    # The PR as each look in turn finds it; the last one stays.
    answer = world["looks"].pop(0) if len(world["looks"]) > 1 else world["looks"][0]
    with open(os.environ["GH_WORLD"], "w") as f:
        json.dump(world, f)
else:
    answer = next(world[key] for part, key in (("/jobs?", "jobs"), ("/reviews?", "reviews"), ("/actions/runs?", "runs"), ("/pulls?", "pulls")) if part in path)
print(json.dumps(answer))
"""


class TestDependabotApprove:
    """Runs dependabot-approve.yml's own script against a stand-in for gh."""

    _FILE = "dependabot-approve.yml"
    _SHA = "a" * 40
    _MOVED = "b" * 40

    def _job(self) -> dict[str, Any]:
        return _workflow(self._FILE)["jobs"]["approve"]

    @staticmethod
    def _run(name: str, conclusion: str | None = "success", run_id: int = 1) -> dict[str, Any]:
        return {
            "id": run_id, "run_attempt": 1, "head_repository": {"full_name": "o/r"}, "path": f".github/workflows/{name}.yml",
            "conclusion": conclusion, "status": "completed" if conclusion else "in_progress",
        }

    @classmethod
    def _pull(cls, number: int = 7, login: str = "dependabot[bot]", sha: str = _SHA, repo: str = "o/r") -> dict[str, Any]:
        return {"number": number, "user": {"login": login}, "head": {"sha": sha, "repo": {"full_name": repo}}, "merged": False, "auto_merge": {}}

    def _world(self) -> dict[str, Any]:
        """What GitHub answers; a list is one item per page."""
        runs = [self._run("ci"), self._run("dependabot-auto-merge", run_id=5), self._run("dependabot-relock", "skipped"), self._run("mobile-sync")]
        return {
            "pulls": [[self._pull()]],
            "looks": [self._pull()],
            "reviews": [[]],
            "runs": [{"total_count": len(runs), "workflow_runs": runs}],
            "jobs": [{"jobs": [{"steps": [{"name": "Hold majors", "conclusion": "skipped"}, {"name": _ELIGIBLE, "conclusion": "success"}]}]}],
            "fails": [],
        }

    @staticmethod
    def _add_run(world: dict[str, Any], run: dict[str, Any]) -> None:
        world["runs"][0]["workflow_runs"].append(run)
        world["runs"][0]["total_count"] += 1

    def _execute(self, tmp_path: Path, world: dict[str, Any], *, sweep: bool = False) -> tuple[int, list[str]]:
        """Run the job's script; returns the exit code and the changes it asked GitHub for, in order."""
        bin_dir = tmp_path / "bin"
        bin_dir.mkdir()
        (bin_dir / "gh").write_text(_GH, encoding="utf-8")
        (bin_dir / "gh").chmod(0o755)
        log, state = tmp_path / "log", tmp_path / "world"
        log.touch()
        state.write_text(json.dumps(world), encoding="utf-8")
        [step] = self._job()["steps"]
        assert step["shell"] == "python"
        env = {
            **os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}", "GH_LOG": str(log), "GH_WORLD": str(state),
            "REPO": "o/r", "DONE_SHA": "" if sweep else self._SHA, "DONE_ID": "" if sweep else "3", "DONE_ATTEMPT": "" if sweep else "1",
        }
        result = subprocess.run([sys.executable, "-c", step["run"]], env=env, check=False, capture_output=True, text=True)
        self._printed = result.stdout
        asked = []
        for line in log.read_text(encoding="utf-8").splitlines():
            if line.startswith("pr merge --auto"):
                assert line == f"pr merge --auto --squash --match-head-commit {self._SHA} --repo o/r 7"
                asked.append("enable")
            elif line.startswith("pr merge --disable-auto"):
                asked.append("disable")
            elif "POST" in line:
                assert "repos/o/r/pulls/7/reviews" in line and f"commit_id={self._SHA}" in line and "event=APPROVE" in line
                asked.append("approve")
            elif "PUT" in line:
                assert "repos/o/r/pulls/7/reviews/77/dismissals" in line
                asked.append("dismiss")
        return result.returncode, asked

    # Auto-merge first: GitHub refuses to enable it on a PR an approval has made mergeable.
    _APPROVED = (0, ["enable", "approve"])

    @pytest.mark.parametrize("sweep", [False, True])
    def test_a_green_eligible_commit_is_approved_and_merged_at_that_commit(self, tmp_path: Path, sweep: bool) -> None:
        assert self._execute(tmp_path, self._world(), sweep=sweep) == self._APPROVED

    def test_a_head_that_moves_before_the_approval_is_not_approved(self, tmp_path: Path) -> None:
        world = self._world() | {"looks": [self._pull(sha=self._MOVED)]}
        assert self._execute(tmp_path, world) == (1, ["enable", "disable"])

    def test_a_head_that_moves_during_the_approval_loses_it_again(self, tmp_path: Path) -> None:
        world = self._world() | {"looks": [self._pull(), self._pull(sha=self._MOVED)]}
        assert self._execute(tmp_path, world) == (1, ["enable", "approve", "disable", "dismiss"])

    def test_an_approval_that_fails_leaves_no_auto_merge_behind(self, tmp_path: Path) -> None:
        assert self._execute(tmp_path, self._world() | {"fails": ["POST"]}) == (1, ["enable", "approve", "disable"])

    def test_the_approval_is_dismissed_even_if_auto_merge_cannot_be_turned_off(self, tmp_path: Path) -> None:
        world = self._world() | {"looks": [self._pull(), self._pull(sha=self._MOVED)], "fails": ["--disable-auto"]}
        assert self._execute(tmp_path, world) == (1, ["enable", "approve", "disable", "dismiss"])

    @pytest.mark.parametrize("conclusion", ["failure", "cancelled", "timed_out", "action_required", "startup_failure", "stale", None])
    @pytest.mark.parametrize("name", ["ci", "mobile-sync", "a-workflow-added-later"])
    def test_any_run_that_is_not_green_stops_it(self, tmp_path: Path, name: str, conclusion: str | None) -> None:
        world = self._world()
        self._add_run(world, self._run(name, conclusion, run_id=99))
        assert self._execute(tmp_path, world) == (0, [])

    def test_a_red_run_on_a_later_page_stops_it(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"][0]["total_count"] += 1
        world["runs"].append({"total_count": 5, "workflow_runs": [self._run("ci", "failure", run_id=99)]})
        assert self._execute(tmp_path, world) == (0, [])

    def test_a_partial_list_of_runs_is_refused(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"][0]["total_count"] += 1
        assert self._execute(tmp_path, world) == (1, [])

    @pytest.mark.parametrize("path", ["/actions/runs?", "/jobs?", "/reviews?"])
    def test_a_lookup_that_fails_is_not_taken_for_an_answer(self, tmp_path: Path, path: str) -> None:
        assert self._execute(tmp_path, self._world() | {"fails": [path]}) == (1, [])

    @pytest.mark.parametrize("name", ["ci", "dependabot-auto-merge"])
    @pytest.mark.parametrize("conclusion", ["absent", "skipped"])
    def test_ci_and_the_eligibility_run_must_have_succeeded(self, tmp_path: Path, name: str, conclusion: str) -> None:
        world = self._world()
        [page] = world["runs"]
        page["workflow_runs"] = [run for run in page["workflow_runs"] if not run["path"].endswith(f"/{name}.yml")]
        page["total_count"] -= 1
        if conclusion != "absent":
            self._add_run(world, self._run(name, conclusion, run_id=5))
        assert self._execute(tmp_path, world) == (0, [])

    def test_a_failure_that_was_rerun_to_green_does_not_count(self, tmp_path: Path) -> None:
        world = self._world()
        self._add_run(world, self._run("mobile-sync", "cancelled", run_id=0))
        assert self._execute(tmp_path, world) == self._APPROVED

    def test_the_run_that_woke_it_counts_as_done_even_if_the_list_lags(self, tmp_path: Path) -> None:
        """It may be the last to finish, and then nothing looks again before the sweep."""
        world = self._world()
        world["runs"][0]["workflow_runs"][0] |= {"id": 3, "status": "in_progress", "conclusion": None}
        assert self._execute(tmp_path, world) == self._APPROVED

    def test_a_newer_attempt_of_that_run_does_not(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"][0]["workflow_runs"][0] |= {"id": 3, "run_attempt": 2, "status": "in_progress", "conclusion": None}
        assert self._execute(tmp_path, world) == (0, [])

    def test_a_forks_runs_on_the_same_commit_are_ignored(self, tmp_path: Path) -> None:
        world = self._world()
        self._add_run(world, self._run("dependabot-auto-merge", "skipped", run_id=99) | {"head_repository": {"full_name": "x/r"}})
        self._add_run(world, self._run("ci", "failure", run_id=98) | {"head_repository": None})
        assert self._execute(tmp_path, world) == self._APPROVED

    def test_a_forks_green_run_does_not_stand_in_for_ours(self, tmp_path: Path) -> None:
        world = self._world()
        world["runs"][0]["workflow_runs"][0] |= {"head_repository": {"full_name": "x/r"}}
        assert self._execute(tmp_path, world) == (0, [])

    @pytest.mark.parametrize("steps", [
        [],
        [{"name": _ELIGIBLE, "conclusion": "skipped"}],
        [{"name": _ELIGIBLE, "conclusion": "success"}, {"name": _ELIGIBLE, "conclusion": "skipped"}],
    ])
    def test_a_commit_not_marked_eligible_is_held(self, tmp_path: Path, steps: list[dict[str, str]]) -> None:
        assert self._execute(tmp_path, self._world() | {"jobs": [{"jobs": [{"steps": steps}]}]}) == (0, [])

    @pytest.mark.parametrize("pull", [
        {"login": "someone"},
        {"repo": "x/r"},
        {"sha": _MOVED},
    ])
    def test_another_authors_pr_a_fork_or_a_newer_push_is_left_alone(self, tmp_path: Path, pull: dict[str, str]) -> None:
        assert self._execute(tmp_path, self._world() | {"pulls": [[self._pull(**pull)]]}) == (0, [])

    def test_a_pr_the_owner_had_approved_is_merged_without_another_approval(self, tmp_path: Path) -> None:
        assert self._execute(tmp_path, self._world() | {"looks": [self._pull() | {"merged": True}]}) == (0, ["enable"])

    @staticmethod
    def _review(**changes: Any) -> dict[str, Any]:
        return {"id": 1, "user": {"login": "github-actions[bot]"}, "state": "APPROVED", "commit_id": "a" * 40, **changes}

    def test_an_approved_commit_is_not_approved_twice(self, tmp_path: Path) -> None:
        assert self._execute(tmp_path, self._world() | {"reviews": [[self._review()]]}) == (0, ["enable"])

    def test_an_approval_on_a_later_page_counts(self, tmp_path: Path) -> None:
        assert self._execute(tmp_path, self._world() | {"reviews": [[], [self._review()]]}) == (0, ["enable"])

    def test_a_failed_call_leaves_an_approved_commit_its_auto_merge(self, tmp_path: Path) -> None:
        """Turning it off would strand the PR: the sweep doesn't take an approved commit up again."""
        world = self._world() | {"reviews": [[self._review()]], "fails": ["--auto"]}
        assert self._execute(tmp_path, world) == (1, ["enable"])

    def test_an_approved_commit_whose_branch_moved_does_lose_it(self, tmp_path: Path) -> None:
        world = self._world() | {"reviews": [[self._review()]], "looks": [self._pull(sha=self._MOVED)]}
        assert self._execute(tmp_path, world) == (1, ["enable", "disable"])

    @pytest.mark.parametrize(("auto_merge", "warns"), [({"merge_method": "squash"}, False), (None, True)])
    def test_the_sweep_says_so_when_an_approved_pr_will_not_merge(self, tmp_path: Path, auto_merge: dict[str, str] | None, warns: bool) -> None:
        world = self._world() | {"reviews": [[self._review()]], "pulls": [[self._pull() | {"auto_merge": auto_merge}]]}
        assert self._execute(tmp_path, world, sweep=True) == (0, [])
        assert ("::warning::#7" in self._printed) is warns

    def test_only_pull_requests_into_main_are_listed(self) -> None:
        [step] = self._job()["steps"]
        assert 'pages("pulls?state=open&base=main&per_page=100")' in step["run"]

    def test_the_sweep_leaves_an_approved_commit_alone(self, tmp_path: Path) -> None:
        """It waits for a code owner, who may have turned auto-merge off."""
        assert self._execute(tmp_path, self._world() | {"reviews": [[self._review()]]}, sweep=True) == (0, [])

    @pytest.mark.parametrize("change", [{"commit_id": _MOVED}, {"state": "DISMISSED"}, {"user": {"login": "someone"}}])
    def test_only_its_own_standing_approval_of_this_commit_counts(self, tmp_path: Path, change: dict[str, Any]) -> None:
        assert self._execute(tmp_path, self._world() | {"reviews": [[self._review(**change)]]}) == self._APPROVED

    def test_the_sweep_goes_on_after_a_pr_that_fails(self, tmp_path: Path) -> None:
        world = self._world() | {"pulls": [[self._pull(6, sha=self._MOVED)], [self._pull()]], "fails": ["pulls/6/"]}
        assert self._execute(tmp_path, world, sweep=True) == (1, ["enable", "approve"])

    def test_every_pull_request_workflow_wakes_it(self) -> None:
        """A workflow missing here could finish last, and then the PR would wait for the sweep."""
        on = [_workflow(path.name) for path in _WORKFLOWS.glob("*.yml")]
        names = {
            workflow["name"] for workflow in on
            if "pull_request" in ([workflow[True]] if isinstance(workflow[True], str) else workflow[True])
        }
        assert set(_workflow(self._FILE)[True]["workflow_run"]["workflows"]) == names

    def test_only_the_sweep_and_this_repositorys_dependabot_branches_start_it(self) -> None:
        assert set(_workflow(self._FILE)[True]) == {"workflow_run", "schedule"}
        assert " ".join(self._job()["if"].split()) == (
            "${{ github.event_name == 'schedule' || (github.event.workflow_run.event == 'pull_request' "
            "&& github.event.workflow_run.conclusion == 'success' "
            "&& github.event.workflow_run.head_repository.full_name == github.repository "
            "&& startsWith(github.event.workflow_run.head_branch, 'dependabot/')) }}"
        )

    def test_no_expression_is_pasted_into_the_script(self) -> None:
        [step] = self._job()["steps"]
        assert "${{" not in step["run"]


def test_relock_guard_validates_the_token() -> None:
    # An expired PAT previously surfaced only as checkout's cryptic
    # "could not read Username"; the guard must probe the API and fail loudly.
    workflow = yaml.safe_load(
        (_REPO_ROOT / ".github" / "workflows" / "dependabot-relock.yml").read_text(encoding="utf-8")
    )
    steps: list[dict[str, Any]] = workflow["jobs"]["push"]["steps"]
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

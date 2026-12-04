"""scripts/agent/wait-runs.sh against a throwaway repo and a fake `gh` that serves canned runs and logs.

Deploys chain off CI through `workflow_run`: the deploy run is created after CI finishes, and its
headSha is main's head at that moment, not the commit it ships. Only its log says what it shipped.
"""
from __future__ import annotations

import json
import os
import stat
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "agent" / "wait-runs.sh"

# One "round" of canned answers per poll: each listing of the merge commit's runs moves to the next.
FAKE_GH = """#!/usr/bin/env python3
import json, os, sys
from pathlib import Path

directory = Path(os.environ["FAKE_DIR"])
state = json.loads((directory / "state.json").read_text())
args = sys.argv[1:]


def opt(name):
    return args[args.index(name) + 1] if name in args else None


counter = directory / "polls"
polls = int(counter.read_text()) if counter.exists() else 0
if args[:2] == ["pr", "view"]:
    print(state["merge_commit"])
elif args[:2] == ["run", "list"]:
    if opt("--commit"):
        polls += 1
        counter.write_text(str(polls))
    current = state["rounds"][min(max(polls, 1), len(state["rounds"])) - 1]
    key = "commit" if opt("--commit") else opt("--workflow")
    answer = current.get(key, [])
    print(answer if isinstance(answer, str) else json.dumps(answer))
elif args[:2] == ["run", "view"]:
    log = state["logs"].get(args[2])
    if log is None:
        sys.exit("log not found")
    print(log)
else:
    sys.exit("unexpected gh call: " + " ".join(args))
"""

CI_WORKFLOW = """name: App CI

on:
  workflow_call:
  # Pushes to main deploy.
  push:
    branches: [main]
    paths:
      - 'apps/app/**'
      - '!apps/app/mobile/**'

jobs: {}
"""

DEPLOY_WORKFLOW = """name: Deploy App

on:
  workflow_dispatch:
  workflow_run:
    workflows: ["App CI"]
    types: [completed]
    branches: [main]

jobs: {}
"""

AFTER = "2999-01-01T00:00:00Z"
BEFORE = "2000-01-01T00:00:00Z"


@dataclass
class Repo:
    path: Path
    older: str
    merge: str
    later: str


def git(cwd: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def commit(repo: Path, file: str, message: str) -> str:
    (repo / file).parent.mkdir(parents=True, exist_ok=True)
    with (repo / file).open("a") as handle:
        handle.write(f"{message}\n")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", message)
    return git(repo, "rev-parse", "HEAD")


def make_repo(tmp_path: Path, changed: str = "apps/app/main.py", message: str = "feat: merge", extra: dict[str, str] | None = None) -> Repo:
    origin = tmp_path / "origin.git"
    git(tmp_path, "init", "-q", "--bare", "-b", "main", str(origin))
    repo = tmp_path / "repo"
    git(tmp_path, "clone", "-q", str(origin), str(repo))
    git(repo, "config", "user.email", "test@example.com")
    git(repo, "config", "user.name", "Test")
    workflows = repo / ".github" / "workflows"
    workflows.mkdir(parents=True)
    (workflows / "ci-app.yml").write_text(CI_WORKFLOW)
    (workflows / "deploy-app.yml").write_text(DEPLOY_WORKFLOW)
    for file, text in (extra or {}).items():
        (workflows / file).write_text(text)
    older = commit(repo, "README.md", "init")
    merge = commit(repo, changed, message)
    later = commit(repo, "docs/later.md", "docs: later")
    git(repo, "push", "-q", "origin", "main")
    return Repo(repo, older, merge, later)


def a_run(run_id: int, workflow: str, conclusion: str = "success", status: str = "completed", *, sha: str = "", event: str = "push", created: str = AFTER) -> dict[str, object]:
    return {
        "databaseId": run_id,
        "workflowName": workflow,
        "status": status,
        "conclusion": conclusion if status == "completed" else "",
        "headSha": sha,
        "event": event,
        "createdAt": created,
        "updatedAt": created,
        "url": f"https://example.test/runs/{run_id}",
    }


def deploy_run(run_id: int, head: str, conclusion: str = "success", status: str = "completed", created: str = AFTER) -> dict[str, object]:
    return a_run(run_id, "Deploy App", conclusion, status, sha=head, event="workflow_run", created=created)


def shipped_log(sha: str) -> str:
    """As `gh run view --log` prints it: the script text mentions DEPLOY_SHA too, only the env block names the commit."""
    return (
        'deploy\tDeploy to VPS\t2026-12-04T18:54:47.0000000Z git show "$DEPLOY_SHA:apps/app/docker-compose.yml"\n'
        f"deploy\tDeploy to VPS\t2026-12-04T18:54:47.8883011Z   DEPLOY_SHA: {sha}\n"
    )


def run(tmp_path: Path, repo: Repo, rounds: list[dict[str, object]], logs: dict[int, str] | None = None, *args: str, ref: str = "", timeout_min: str = "1", subdirectory: str = "") -> subprocess.CompletedProcess[str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    gh = bin_dir / "gh"
    gh.write_text(FAKE_GH)
    gh.chmod(gh.stat().st_mode | stat.S_IEXEC)
    state = {"merge_commit": repo.merge, "rounds": rounds, "logs": {str(k): v for k, v in (logs or {}).items()}}
    (tmp_path / "state.json").write_text(json.dumps(state))
    env = {
        **os.environ,
        "FAKE_DIR": str(tmp_path),
        "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}",
        "WAIT_RUNS_POLL_SECONDS": "0",
    }
    return subprocess.run(
        ["bash", str(SCRIPT), ref or repo.merge, "--timeout-min", timeout_min, *args],
        cwd=repo.path / subdirectory, env=env, capture_output=True, text=True, timeout=120,
    )


def ci(repo: Repo, conclusion: str = "success", status: str = "completed") -> dict[str, object]:
    return a_run(1, "App CI", conclusion, status, sha=repo.merge)


def test_does_not_pass_on_ci_alone_before_the_deploy_exists(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    out = run(tmp_path, repo, [{"commit": [ci(repo)]}], timeout_min="0")
    assert out.returncode == 2, out.stdout + out.stderr
    assert "Deploy App" in out.stderr
    assert "never appeared" in out.stderr


def test_waits_for_a_deploy_that_is_created_after_ci_finishes(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    rounds = [
        {"commit": [ci(repo, status="in_progress")]},
        {"commit": [ci(repo)]},
        {"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later, status="in_progress")]},
        {"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later)]},
    ]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.merge)})
    assert out.returncode == 0, out.stdout + out.stderr
    assert (tmp_path / "polls").read_text() == "4"
    assert "https://example.test/runs/5" in out.stdout


def test_accepts_a_deploy_of_a_later_commit_that_contains_the_merge(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later)]}]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.later)})
    assert out.returncode == 0, out.stdout + out.stderr
    assert repo.later[:9] in out.stdout


def test_a_deploy_whose_head_is_the_merge_but_shipped_an_older_commit_does_not_count(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    older_ship = deploy_run(4, repo.merge)
    rounds = [{"commit": [ci(repo), older_ship], "deploy-app.yml": [older_ship]}]
    out = run(tmp_path, repo, rounds, {4: shipped_log(repo.older)}, timeout_min="0")
    assert out.returncode == 2, out.stdout + out.stderr
    assert "never appeared" in out.stderr


def test_a_deploy_created_before_the_merge_is_not_even_read(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": [deploy_run(3, repo.older, created=BEFORE)]}]
    out = run(tmp_path, repo, rounds, {3: shipped_log(repo.merge)}, timeout_min="0")
    assert out.returncode == 2, out.stdout + out.stderr


def test_says_so_when_a_successful_deploys_commit_cannot_be_read(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later)]}]
    out = run(tmp_path, repo, rounds, {}, timeout_min="0")
    assert out.returncode == 2
    assert "couldn't read" in out.stderr
    assert "https://example.test/runs/5" in out.stderr


@pytest.mark.parametrize(
    "log_line",
    ["  DEPLOY_SHA: {sha}", "  ref: {sha}", "  HEAD_SHA: {sha}"],
    ids=["failed on the server", "failed in the image build", "failed choosing the commit"],
)
def test_a_failed_deploy_of_the_merge_fails(tmp_path: Path, log_line: str) -> None:
    repo = make_repo(tmp_path)
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later, "failure")]}]
    log = f"deploy\tstep\t2026-12-04T18:54:47.8883011Z {log_line.format(sha=repo.merge)}\n"
    out = run(tmp_path, repo, rounds, {5: log})
    assert out.returncode == 1, out.stdout + out.stderr
    assert "https://example.test/runs/5" in out.stdout


def test_a_failed_deploy_is_forgiven_once_another_run_ships_the_merge(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    runs = [deploy_run(6, repo.later), deploy_run(5, repo.later, "failure")]
    out = run(tmp_path, repo, [{"commit": [ci(repo)], "deploy-app.yml": runs}], {5: shipped_log(repo.merge), 6: shipped_log(repo.later)})
    assert out.returncode == 0, out.stdout + out.stderr


def test_skipped_and_superseded_deploy_runs_are_passed_over(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    runs = [deploy_run(7, repo.later, "skipped"), deploy_run(6, repo.later, "cancelled"), deploy_run(5, repo.later, status="queued")]
    done = [deploy_run(7, repo.later, "skipped"), deploy_run(6, repo.later, "cancelled"), deploy_run(5, repo.later)]
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": runs}, {"commit": [ci(repo)], "deploy-app.yml": done}]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.later)})
    assert out.returncode == 0, out.stdout + out.stderr


def test_failed_ci_on_the_merge_fails_without_waiting_for_a_deploy(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    out = run(tmp_path, repo, [{"commit": [ci(repo, "failure")]}])
    assert out.returncode == 1, out.stdout + out.stderr
    assert "App CI" in out.stdout


def test_ci_superseded_by_a_later_commit_waits_for_the_deploy_of_that_one(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    newer = a_run(2, "App CI", sha=repo.later)
    rounds = [{"commit": [ci(repo, "cancelled")], "App CI": [newer], "deploy-app.yml": [deploy_run(5, repo.later)]}]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.later)})
    assert out.returncode == 0, out.stdout + out.stderr
    assert "superseded" in out.stdout


def test_cancelled_ci_with_nothing_newer_fails(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    older = a_run(2, "App CI", sha=repo.older)
    out = run(tmp_path, repo, [{"commit": [ci(repo, "cancelled")], "App CI": [older]}])
    assert out.returncode == 1, out.stdout + out.stderr
    assert "cancelled" in out.stdout


@pytest.mark.parametrize(("conclusion", "status"), [("", "in_progress"), ("failure", "completed")])
def test_cancelled_ci_is_not_passed_until_its_replacement_succeeds(tmp_path: Path, conclusion: str, status: str) -> None:
    repo = make_repo(tmp_path)
    ours = a_run(1, "Integration", "cancelled", sha=repo.merge)
    newer = a_run(2, "Integration", conclusion, status, sha=repo.later)
    out = run(tmp_path, repo, [{"commit": [ours], "Integration": [newer]}], None, "--workflow", "Integration", timeout_min="0")
    expected = 2 if status == "in_progress" else 1
    assert out.returncode == expected, out.stdout + out.stderr
    assert "https://example.test/runs/" in out.stdout + out.stderr


def test_waits_for_the_replacement_of_cancelled_ci_to_finish(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    ours = a_run(1, "Integration", "cancelled", sha=repo.merge)
    rounds = [
        {"commit": [ours], "Integration": [a_run(2, "Integration", status="in_progress", sha=repo.later)]},
        {"commit": [ours], "Integration": [a_run(2, "Integration", sha=repo.later)]},
    ]
    out = run(tmp_path, repo, rounds, None, "--workflow", "Integration")
    assert out.returncode == 0, out.stdout + out.stderr
    assert (tmp_path / "polls").read_text() == "2"


def test_expects_the_deploy_when_run_from_a_subdirectory(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    out = run(tmp_path, repo, [{"commit": [ci(repo)]}], timeout_min="0", subdirectory="apps/app")
    assert out.returncode == 2, out.stdout + out.stderr
    assert "never appeared" in out.stderr


def test_output_from_gh_that_is_not_json_is_waited_out(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    out = run(tmp_path, repo, [{"commit": "<html>"}], timeout_min="0")
    assert out.returncode == 2, out.stdout + out.stderr
    assert "Traceback" not in out.stderr


@pytest.mark.parametrize(
    ("changed", "message"),
    [("apps/app/mobile/App.tsx", "feat: phone only"), ("docs/a.md", "docs: a"), ("apps/app/main.py", "chore: x [skip ci]"), ("apps/app/main.py", "chore: x\n\n\nskip-checks: true")],
)
def test_no_deploy_is_expected_when_the_merge_triggers_no_deploying_ci(tmp_path: Path, changed: str, message: str) -> None:
    repo = make_repo(tmp_path, changed, message)
    other = a_run(9, "Gitleaks", sha=repo.merge)
    out = run(tmp_path, repo, [{"commit": [other]}])
    assert out.returncode == 0, out.stdout + out.stderr


def test_waits_for_the_ci_run_that_is_not_listed_yet(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    other = a_run(9, "Gitleaks", sha=repo.merge)
    out = run(tmp_path, repo, [{"commit": [other]}], timeout_min="0")
    assert out.returncode == 2
    assert "App CI" in out.stderr


def test_workflow_filter_limits_what_is_waited_for(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    other = a_run(9, "Gitleaks", sha=repo.merge)
    out = run(tmp_path, repo, [{"commit": [ci(repo), other]}], None, "--workflow", "Gitleaks")
    assert out.returncode == 0, out.stdout + out.stderr


def test_takes_a_pr_number_or_a_short_sha(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later)]}]
    for ref in ("7", repo.merge[:12]):
        out = run(tmp_path, repo, rounds, {5: shipped_log(repo.merge)}, ref=ref)
        assert out.returncode == 0, out.stdout + out.stderr


def test_a_ci_run_listed_on_the_commit_expects_its_deploy_whatever_the_last_commit_changed(tmp_path: Path) -> None:
    """A rebase merge or multi-commit push: GitHub judged the whole push, the tip's own diff is docs."""
    repo = make_repo(tmp_path, "docs/a.md", "docs: tip of a multi-commit push")
    out = run(tmp_path, repo, [{"commit": [ci(repo)]}], timeout_min="0")
    assert out.returncode == 2, out.stdout + out.stderr
    assert "Deploy App never appeared" in out.stderr


def test_waits_for_every_push_workflow_the_commit_sets_off(tmp_path: Path) -> None:
    lint = "name: Lint CI\n\non:\n  push:\n    branches: [main]\n\njobs: {}\n"
    repo = make_repo(tmp_path, extra={"lint.yml": lint})
    rounds = [{"commit": [ci(repo)], "deploy-app.yml": [deploy_run(5, repo.later)]}]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.merge)}, timeout_min="0")
    assert out.returncode == 2, out.stdout + out.stderr
    assert "Lint CI hasn't started" in out.stderr
    rounds[0]["commit"] = [ci(repo), a_run(8, "Lint CI", sha=repo.merge)]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.merge)})
    assert out.returncode == 0, out.stdout + out.stderr


def test_githubs_own_dependabot_update_runs_are_not_the_commits(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    update = a_run(9, "Dependabot Updates", "failure", sha=repo.merge, event="dynamic")
    rounds = [{"commit": [ci(repo), update], "deploy-app.yml": [deploy_run(5, repo.later)]}]
    out = run(tmp_path, repo, rounds, {5: shipped_log(repo.merge)})
    assert out.returncode == 0, out.stdout + out.stderr
    assert "Dependabot" not in out.stdout


def test_a_failure_is_reported_as_one_even_when_something_else_is_still_going_at_the_deadline(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    runs = [ci(repo, status="in_progress"), a_run(9, "Gitleaks", "failure", sha=repo.merge)]
    out = run(tmp_path, repo, [{"commit": runs}], timeout_min="0")
    assert out.returncode == 1, out.stdout + out.stderr
    assert "Gitleaks" in out.stdout
    assert "still waiting" in out.stderr


def test_finds_the_deploy_gates_helpers_without_help_from_another_modules_import() -> None:
    program = (
        "import sys, types\n"
        f"sys.path.insert(0, {str(SCRIPT.parent)!r})\n"
        "stub = types.ModuleType('deploy_chains')\n"
        "stub.__getattr__ = lambda name: None\n"
        "sys.modules['deploy_chains'] = stub\n"
        "import wait_runs\n"
    )
    out = subprocess.run([sys.executable, "-I", "-c", program], capture_output=True, text=True)
    assert out.returncode == 0, out.stderr


def test_unknown_option_is_a_usage_error(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    assert run(tmp_path, repo, [{}], None, "--nope").returncode == 64

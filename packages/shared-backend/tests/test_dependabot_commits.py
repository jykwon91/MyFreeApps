"""Which commits on a Dependabot PR may merge by themselves, and how the relock workflow makes its own."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
import yaml

_REPO_ROOT = Path(__file__).resolve().parents[3]
_WORKFLOWS = _REPO_ROOT / ".github" / "workflows"
_RELOCK_WORKFLOW = yaml.safe_load((_WORKFLOWS / "dependabot-relock.yml").read_text(encoding="utf-8"))
_RELOCK = _RELOCK_WORKFLOW["jobs"]
_AUTO_MERGE = yaml.safe_load((_WORKFLOWS / "dependabot-auto-merge.yml").read_text(encoding="utf-8"))["jobs"]


def _script(job: dict[str, Any], name_prefix: str) -> str:
    [step] = [step for step in job["steps"] if step.get("name", "").startswith(name_prefix)]
    assert step["shell"] == "python" and "${{" not in step["run"]
    return step["run"]


_GH = """#!/usr/bin/env python3
import json, os, sys
world = json.loads(os.environ["GH_WORLD"])
path = sys.argv[-1]
assert "--paginate" in sys.argv and "--slurp" in sys.argv
if "/pulls/7/commits" in path:
    print(json.dumps(world["commits"]))
else:
    sha = path.split("/commits/")[1].split("?")[0]
    print(json.dumps([{"files": page} for page in world["files"][sha]]))
"""


def _commit(
    sha: str, login: str | None, *, verified: bool, name: str = "dependabot[bot]", committer: str | None = "web-flow", parents: int = 1,
) -> dict[str, Any]:
    return {
        "sha": sha * 40, "author": {"login": login} if login else None,
        "committer": {"login": committer} if committer else None, "parents": [{"sha": "0" * 40}] * parents,
        "commit": {"author": {"name": name}, "verification": {"verified": verified}},
    }


def _file(name: str, status: str = "modified") -> dict[str, str]:
    return {"filename": name, "status": status}


_BUMP = _commit("a", "dependabot[bot]", verified=True)
_RELOCK_COMMIT = _commit("b", "github-actions[bot]", verified=False, name="github-actions[bot]")
# What the relock workflow's commits on past PRs changed.
_LOCKS = [_file("apps/myrecipes/backend/uv.lock"), _file("apps/myrecipes/backend/requirements.txt"), _file("packages/shared-backend/uv.lock")]


class TestWhoseCommits:
    def _safe(self, tmp_path: Path, commits: list[list[dict[str, Any]]], files: list[list[dict[str, str]]] | None = None, head: str | None = None) -> str:
        (tmp_path / "gh").write_text(_GH, encoding="utf-8")
        (tmp_path / "gh").chmod(0o755)
        output = tmp_path / "output"
        env = {
            **os.environ, "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}", "GITHUB_OUTPUT": str(output),
            "GH_WORLD": json.dumps({"commits": commits, "files": {"b" * 40: files or [[]]}}), "REPO": "o/r", "PR_NUMBER": "7",
            "HEAD_SHA": head or next((commit["sha"] for page in reversed(commits) for commit in reversed(page)), "f" * 40),
        }
        subprocess.run([sys.executable, "-c", _script(_AUTO_MERGE["auto-merge"], "Verify every commit")], env=env, check=True, capture_output=True)
        return output.read_text(encoding="utf-8").strip()

    def test_dependabots_signed_commit_is_accepted(self, tmp_path: Path) -> None:
        assert self._safe(tmp_path, [[_BUMP]]) == "safe=true"

    def test_a_relock_commit_on_top_is_accepted(self, tmp_path: Path) -> None:
        assert self._safe(tmp_path, [[_BUMP, _RELOCK_COMMIT]], [_LOCKS]) == "safe=true"

    @pytest.mark.parametrize("commit", [
        _commit("c", "dependabot[bot]", verified=False),
        _commit("c", "dependabot[bot]", verified=True, committer="someone"),
        _commit("c", "dependabot[bot]", verified=True, committer=None),
        _commit("c", "someone", verified=True),
        _commit("c", None, verified=False),
        _commit("c", None, verified=False, name="github-actions[bot]"),
    ])
    def test_any_other_commit_is_held_whatever_name_it_carries(self, tmp_path: Path, commit: dict[str, Any]) -> None:
        assert self._safe(tmp_path, [[_BUMP, commit]]) == "safe=false"

    @pytest.mark.parametrize("files", [
        [[*_LOCKS, _file("apps/myrecipes/backend/app/main.py")]],
        [_LOCKS, [_file("apps/myrecipes/backend/pyproject.toml")]],
        [[_file("apps/myrecipes/backend/nested/uv.lock")]],
        [[_file("requirements.txt")]],
        [[_file("apps/myrecipes/backend/uv.lock", "renamed")]],
        [[_file("apps/myrecipes/backend/uv.lock", "removed")]],
        [[]],
    ])
    def test_a_relock_commit_that_changes_anything_else_is_held(self, tmp_path: Path, files: list[list[dict[str, str]]]) -> None:
        assert self._safe(tmp_path, [[_BUMP, _RELOCK_COMMIT]], files) == "safe=false"

    def test_a_merge_commit_is_held(self, tmp_path: Path) -> None:
        merge = _commit("b", "github-actions[bot]", verified=False, parents=2)
        assert self._safe(tmp_path, [[_BUMP, merge]], [_LOCKS]) == "safe=false"

    def test_a_commit_on_a_later_page_is_checked_too(self, tmp_path: Path) -> None:
        assert self._safe(tmp_path, [[_BUMP], [_commit("c", "someone", verified=True)]]) == "safe=false"

    def test_a_list_without_the_commit_just_pushed_is_held(self, tmp_path: Path) -> None:
        assert self._safe(tmp_path, [[_BUMP]], head="c" * 40) == "safe=false"

    def test_the_head_it_looks_for_is_the_one_that_started_the_run(self) -> None:
        [step] = [step for step in _AUTO_MERGE["auto-merge"]["steps"] if step.get("id") == "authors"]
        assert step["env"]["HEAD_SHA"] == "${{ github.event.pull_request.head.sha }}"

    @pytest.mark.parametrize("count", [0, 250])
    def test_a_list_that_may_be_incomplete_is_held(self, tmp_path: Path, count: int) -> None:
        assert self._safe(tmp_path, [[_BUMP] * count]) == "safe=false"


class TestRelockJobs:
    def test_the_job_that_resolves_packages_has_no_secret(self) -> None:
        relock = _RELOCK["relock"]
        [script] = [step["run"] for step in relock["steps"] if step["name"].startswith("Relock every backend")]
        assert script.count("uv lock") == script.count("uv lock --no-build") == 1
        assert "secrets" not in str(relock) and "github.token" not in str(relock)
        assert "permissions" not in relock
        # What the job inherits.
        assert _RELOCK_WORKFLOW["permissions"] == {"contents": "read"}
        assert "env" not in _RELOCK_WORKFLOW
        assert relock["if"] == "${{ github.actor == 'dependabot[bot]' }}"

    def test_the_job_with_the_secret_runs_nothing_from_the_pull_request(self) -> None:
        push = _RELOCK["push"]
        used = {step["uses"].split("@")[0] for step in push["steps"] if "uses" in step}
        assert used == {"actions/checkout", "actions/download-artifact"}
        # A new step needs a look at what it runs: this is the job with the token.
        assert [step["name"] for step in push["steps"]] == [
            "Check relock token is configured and valid", "Checkout PR head", "Download the lock files",
            "Accept only the lock files this repository already has", "Commit and push",
        ]
        assert {line.split()[0] for line in push["steps"][-1]["run"].splitlines() if not line.lstrip().startswith("#")} == {"set", "git", "push"}
        # Only the two steps that talk to GitHub with it.
        assert [step["name"] for step in push["steps"] if "secrets" in str(step)] == [
            "Check relock token is configured and valid", "Commit and push",
        ]

    def test_no_checkout_leaves_a_credential_on_disk(self) -> None:
        for job in _RELOCK.values():
            for step in job["steps"]:
                if step.get("uses", "").startswith("actions/checkout@"):
                    assert step["with"]["persist-credentials"] is False
                    assert "token" not in step["with"]

    def test_no_branch_name_is_pasted_into_a_script(self) -> None:
        for job in _RELOCK.values():
            for step in job["steps"]:
                assert "${{" not in step.get("run", ""), step["name"]


class TestAcceptedFiles:
    _LOCK = "apps/myrecipes/backend/uv.lock"

    @pytest.fixture
    def repo(self, tmp_path: Path) -> Path:
        repo = tmp_path / "repo"
        for name in (self._LOCK, "apps/myrecipes/backend/main.py"):
            (repo / name).parent.mkdir(parents=True, exist_ok=True)
            (repo / name).write_text("old", encoding="utf-8")
        link = repo / "apps" / "linked" / "backend"
        link.mkdir(parents=True)
        (link / "uv.lock").symlink_to("../../myrecipes/backend/main.py")
        subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
        subprocess.run(["git", "add", "-A"], cwd=repo, check=True)
        return repo

    def _accept(self, repo: Path, files: dict[str, str]) -> int:
        locks = repo.parent / "locks"
        for name, content in files.items():
            (locks / name).parent.mkdir(parents=True, exist_ok=True)
            (locks / name).write_text(content, encoding="utf-8")
        script = _script(_RELOCK["push"], "Accept only the lock files")
        return subprocess.run([sys.executable, "-c", script], cwd=repo, env={**os.environ, "LOCKS": str(locks)}, check=False, capture_output=True).returncode

    def _changed(self, repo: Path) -> list[str]:
        return subprocess.run(["git", "diff", "--name-only"], cwd=repo, check=True, capture_output=True, text=True).stdout.split()

    def test_a_lock_file_is_taken_over(self, repo: Path) -> None:
        assert self._accept(repo, {self._LOCK: "new"}) == 0
        assert (repo / self._LOCK).read_text(encoding="utf-8") == "new"
        assert self._changed(repo) == [self._LOCK]

    @pytest.mark.parametrize("extra", [
        "apps/myrecipes/backend/main.py",
        "apps/unknown/backend/uv.lock",
        "apps/linked/backend/uv.lock",
        ".github/workflows/ci.yml",
        "uv.lock",
    ])
    def test_one_unexpected_file_refuses_them_all(self, repo: Path, extra: str) -> None:
        assert self._accept(repo, {self._LOCK: "new", extra: "new"}) != 0
        assert self._changed(repo) == []

    def test_a_link_is_refused(self, repo: Path) -> None:
        lock = repo.parent / "locks" / self._LOCK
        lock.parent.mkdir(parents=True)
        lock.symlink_to(repo / "apps/myrecipes/backend/main.py")
        assert self._accept(repo, {}) != 0
        assert self._changed(repo) == []


class TestPush:
    _LOCK = "apps/myrecipes/backend/uv.lock"

    @staticmethod
    def _git(cwd: Path, *args: str) -> str:
        identity = ["-c", "user.name=t", "-c", "user.email=t@example.com"]
        return subprocess.run(["git", *identity, *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()

    @pytest.fixture
    def clone(self, tmp_path: Path) -> Path:
        """A checkout with a relocked file, next to the `o/r.git` it came from."""
        remote, clone = tmp_path / "o" / "r.git", tmp_path / "clone"
        subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True)
        subprocess.run(["git", "init", "-q", str(clone)], check=True)
        lock = clone / self._LOCK
        lock.parent.mkdir(parents=True)
        lock.write_text("old", encoding="utf-8")
        self._git(clone, "add", "-A")
        self._git(clone, "commit", "-qm", "bump")
        self._git(clone, "push", "-q", str(remote), "HEAD:refs/heads/dependabot/x")
        lock.write_text("new", encoding="utf-8")
        (clone / "stray.txt").write_text("stray", encoding="utf-8")
        return clone

    def _push(self, clone: Path) -> int:
        script = _RELOCK["push"]["steps"][-1]["run"]
        env = {
            **os.environ, "REPO": "o/r", "HEAD_REF": "dependabot/x", "HEAD_SHA": self._git(clone, "rev-parse", "HEAD"), "RELOCK_TOKEN": "t",
            "GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": f"url.{clone.parent}/.insteadOf", "GIT_CONFIG_VALUE_0": "https://github.com/",
        }
        return subprocess.run(["bash", "-e", "-c", script], cwd=clone, env=env, check=False, capture_output=True).returncode

    def test_it_pushes_the_lock_file_and_nothing_else(self, clone: Path) -> None:
        assert self._push(clone) == 0
        remote = clone.parent / "o" / "r.git"
        assert self._git(remote, "show", f"dependabot/x:{self._LOCK}") == "new"
        assert self._git(remote, "diff", "--name-only", "dependabot/x~1", "dependabot/x") == self._LOCK

    def test_a_branch_that_moved_keeps_its_newer_commit(self, clone: Path) -> None:
        remote = clone.parent / "o" / "r.git"
        newer = self._git(clone, "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "newer")
        self._git(clone, "push", "-q", str(remote), f"{newer}:refs/heads/dependabot/x")
        assert self._push(clone) != 0
        assert self._git(remote, "rev-parse", "dependabot/x") == newer

    def test_a_deleted_branch_stays_deleted(self, clone: Path) -> None:
        remote = clone.parent / "o" / "r.git"
        self._git(remote, "update-ref", "-d", "refs/heads/dependabot/x")
        assert self._push(clone) != 0
        assert self._git(remote, "for-each-ref") == ""

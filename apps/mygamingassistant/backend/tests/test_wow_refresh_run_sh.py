"""Behaviour of the macOS runner and installer, run for real against a throwaway HOME, repo and stub commands."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

import pytest

pytestmark = pytest.mark.skipif(sys.platform == "win32", reason="run.sh and install.sh are for macOS")

DAILY = Path(__file__).resolve().parents[1] / "scripts" / "wow_refresh" / "daily"
APP = Path("apps/mygamingassistant/backend")
SECRET_MARKER = "super-secret-value-do-not-leak"


@dataclass
class Harness:
    root: Path
    repo: Path
    state: Path
    stubs: Path
    runner: Path
    env: dict[str, str]

    def run(self, *extra: str, timeout: int = 60) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["bash", str(self.runner), "--repo", str(self.repo), "--state-dir", str(self.state), *extra],
            capture_output=True,
            text=True,
            env=self.env,
            timeout=timeout,
            check=False,
        )

    def log(self) -> str:
        return "\n".join(path.read_text() for path in sorted((self.state / "logs").glob("*.log")))

    def secret_files(self) -> list[Path]:
        return [
            path
            for worktree in (self.root / "repo-worktrees").glob("wow-daily-*")
            for path in (worktree / APP / ".env", worktree / APP / "scripts" / ".env.r2")
            if path.exists()
        ]


def _git(cwd: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


def _stub(path: Path, body: str) -> None:
    path.write_text("#!/bin/bash\n" + body)
    path.chmod(0o755)


@pytest.fixture
def harness(tmp_path: Path) -> Harness:
    repo = tmp_path / "repo"
    daily = repo / APP / "scripts" / "wow_refresh" / "daily"
    daily.mkdir(parents=True)
    (daily / "run.sh").write_bytes((DAILY / "run.sh").read_bytes())
    (daily / "prompt.md").write_text("prompt\n")
    (repo / ".gitignore").write_text(".env\n.env.r2\n.venv/\n")
    origin = tmp_path / "origin.git"
    _git(tmp_path, "init", "--bare", "-q", str(origin))
    _git(repo, "init", "-q", "-b", "main")
    _git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "add", "-A")
    _git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "init")
    _git(repo, "remote", "add", "origin", str(origin))
    _git(repo, "push", "-q", "origin", "main")
    _git(repo, "fetch", "-q", "origin")
    (repo / APP / ".env").write_text(f"SECRET={SECRET_MARKER}\n")
    (repo / APP / "scripts").mkdir(exist_ok=True)
    (repo / APP / "scripts" / ".env.r2").write_text(f"R2={SECRET_MARKER}\n")

    stubs = tmp_path / "stubs"
    stubs.mkdir()
    # caffeinate records what it was asked to run, then runs it, like the real one.
    _stub(stubs / "caffeinate", 'echo "$@" > "$STUB_DIR/caffeinate.args"\nshift\nexec "$@"\n')
    _stub(stubs / "osascript", 'echo "$@" >> "$STUB_DIR/notices"\n')
    home = tmp_path / "home"
    home.mkdir()
    state = tmp_path / "state"
    runner = tmp_path / "installed-run.sh"
    runner.write_bytes((DAILY / "run.sh").read_bytes())
    env = {
        "PATH": f"{stubs}:{os.environ['PATH']}",
        "HOME": str(home),
        "STUB_DIR": str(stubs),
        "STOP_GRACE_SECONDS": "3",
    }
    return Harness(tmp_path, repo, state, stubs, runner, env)


def _with_venv(h: Harness) -> None:
    bin_dir = h.repo / APP / ".venv" / "bin"
    bin_dir.mkdir(parents=True)
    _stub(bin_dir / "python", "exit 0\n")


def test_arguments_survive_the_caffeinate_restart_even_from_a_relative_path(harness: Harness) -> None:
    result = subprocess.run(
        ["bash", harness.runner.name, "--repo", str(harness.repo), "--state-dir", str(harness.state), "--dry-run"],
        cwd=harness.runner.parent,
        capture_output=True,
        text=True,
        env=harness.env,
        check=False,
        timeout=60,
    )
    assert result.returncode != 127, result.stderr
    args = (harness.stubs / "caffeinate.args").read_text().split()
    assert args[:3] == ["-i", "/bin/bash", str(harness.runner)]
    assert args[3:5] == ["--repo", str(harness.repo)]
    assert "--dry-run" in args


def test_a_missing_venv_stops_the_run_and_leaves_no_secrets_in_the_kept_worktree(harness: Harness) -> None:
    result = harness.run("--dry-run")
    assert result.returncode == 1
    assert "Missing the backend venv" in harness.log()
    assert list((harness.root / "repo-worktrees").glob("wow-daily-*")), "the worktree is kept for a person"
    assert harness.secret_files() == []
    assert not (harness.state / "run.lock").exists()


def test_the_timeout_stops_claude_and_its_children_and_removes_the_secrets(harness: Harness) -> None:
    _with_venv(harness)
    child_pid = harness.root / "child.pid"
    _stub(harness.stubs / "claude", f'sleep 300 &\necho $! > "{child_pid}"\nwait\n')
    result = harness.run("--timeout-seconds", "2")
    assert result.returncode == 1
    assert "claude ran past" in harness.log()
    assert harness.secret_files() == []
    assert not (harness.state / "run.lock").exists()
    pid = int(child_pid.read_text())
    deadline = time.time() + 5
    while time.time() < deadline:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            break
        time.sleep(0.2)
    else:
        os.kill(pid, 9)
        pytest.fail("claude's child was left running")


def test_a_run_that_ends_nothing_new_removes_its_worktree_and_exports_the_unattended_flag(harness: Harness) -> None:
    _with_venv(harness)
    seen = harness.root / "seen.env"
    _stub(harness.stubs / "claude", f'echo "$MGA_UNATTENDED" > "{seen}"\necho "RESULT: nothing-new"\n')
    result = harness.run()
    assert result.returncode == 0, harness.log()
    assert seen.read_text().strip() == "1"
    assert "done: nothing-new" in harness.log()
    assert not list((harness.root / "repo-worktrees").glob("wow-daily-*"))
    assert SECRET_MARKER not in harness.log() + result.stdout + result.stderr


def test_leftover_secrets_from_a_killed_run_are_cleared_at_the_next_start(harness: Harness) -> None:
    leftover = harness.root / "repo-worktrees" / "wow-daily-19990101-0000" / APP
    (leftover / "scripts").mkdir(parents=True)
    (leftover / ".env").write_text("x")
    (leftover / "scripts" / ".env.r2").write_text("x")
    harness.run("--dry-run")
    assert not (leftover / ".env").exists()
    assert not (leftover / "scripts" / ".env.r2").exists()


def test_a_lock_held_by_a_live_but_unrelated_process_is_not_honoured(harness: Harness) -> None:
    _with_venv(harness)
    unrelated = subprocess.Popen(["sleep", "30"])
    try:
        (harness.state / "run.lock").mkdir(parents=True)
        (harness.state / "run.lock" / "pid").write_text(str(unrelated.pid))
        result = harness.run("--dry-run")
        assert result.returncode == 0, harness.log()
        assert "done: nothing-new" in harness.log()
    finally:
        unrelated.kill()
        unrelated.wait()


def test_a_fresh_lock_with_no_pid_yet_is_treated_as_held_and_the_skip_is_announced(harness: Harness) -> None:
    (harness.state / "run.lock").mkdir(parents=True)
    result = harness.run()
    assert result.returncode == 0
    assert (harness.state / "run.lock").is_dir()
    assert "skipped" in (harness.state / "skipped.log").read_text()
    assert "skipped" in (harness.stubs / "notices").read_text()
    assert not (harness.state / "logs").exists() or not list((harness.state / "logs").glob("*.log"))


def test_an_old_lock_with_no_pid_is_recovered(harness: Harness) -> None:
    _with_venv(harness)
    lock = harness.state / "run.lock"
    lock.mkdir(parents=True)
    old = time.time() - 600
    os.utime(lock, (old, old))
    assert harness.run("--dry-run").returncode == 0
    assert "done: nothing-new" in harness.log()


def test_the_run_stops_when_the_hash_cannot_be_computed(harness: Harness) -> None:
    _with_venv(harness)
    _stub(harness.stubs / "shasum", "exit 1\n")
    result = harness.run("--dry-run")
    assert result.returncode == 1
    assert "Could not hash run.sh" in harness.log()
    assert harness.secret_files() == []


def test_a_stale_installed_copy_stops_with_the_reinstall_message(harness: Harness) -> None:
    harness.runner.write_text(harness.runner.read_text() + "\n# old\n")
    result = harness.run("--dry-run")
    assert result.returncode == 1
    assert "Re-run install.sh" in harness.log()


# --- install.sh --------------------------------------------------------------


@pytest.fixture
def install_env(tmp_path: Path) -> tuple[dict[str, str], Path, Path]:
    home = tmp_path / "home"
    home.mkdir()
    stubs = tmp_path / "stubs"
    stubs.mkdir()
    _stub(stubs / "launchctl", 'echo "$@" >> "$STUB_DIR/launchctl.calls"\n[ "$1" = print ] && exit 1\nexit 0\n')
    env = {**os.environ, "HOME": str(home), "PATH": f"{stubs}:{os.environ['PATH']}", "STUB_DIR": str(stubs)}
    return env, home, stubs


def _install(env: dict[str, str], *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["bash", str(DAILY / "install.sh"), *args], capture_output=True, text=True, env=env, check=False, timeout=60)


def test_install_apply_copies_the_runner_writes_the_plist_and_loads_it(install_env: tuple[dict[str, str], Path, Path]) -> None:
    env, home, stubs = install_env
    result = _install(env, "--apply")
    assert result.returncode == 0, result.stderr
    support = home / "Library" / "Application Support" / "MGAWowRefresh"
    assert (support / "run.sh").read_bytes() == (DAILY / "run.sh").read_bytes()
    assert (home / "Library" / "LaunchAgents" / "org.myfreeapps.mga-wow-refresh.plist").is_file()
    calls = (stubs / "launchctl.calls").read_text()
    assert "bootout" in calls and "bootstrap" in calls
    assert calls.index("bootout") < calls.index("bootstrap")
    assert "launchctl kickstart -k" in result.stdout


def test_install_apply_stops_before_loading_when_a_step_fails(install_env: tuple[dict[str, str], Path, Path]) -> None:
    env, home, stubs = install_env
    library = home / "Library"
    library.mkdir()
    (library / "Application Support").write_text("a file where the folder should be")
    result = _install(env, "--apply")
    assert result.returncode == 1
    assert not (stubs / "launchctl.calls").exists()


def test_install_apply_refuses_to_replace_the_agent_during_a_run_unless_forced(install_env: tuple[dict[str, str], Path, Path]) -> None:
    env, home, stubs = install_env
    lock = home / "Library" / "Application Support" / "MGAWowRefresh" / "run.lock"
    lock.mkdir(parents=True)
    holder = subprocess.Popen(["bash", "-c", "exec -a run.sh sleep 30"])
    try:
        (lock / "pid").write_text(str(holder.pid))
        refused = _install(env, "--apply")
        assert refused.returncode == 1 and "in progress" in refused.stderr
        assert not (stubs / "launchctl.calls").exists()
        assert _install(env, "--apply", "--force").returncode == 0
    finally:
        holder.kill()
        holder.wait()

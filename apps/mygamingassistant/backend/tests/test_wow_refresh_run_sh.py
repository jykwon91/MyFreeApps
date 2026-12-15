"""Behaviour of the macOS runner and installer, run for real against a throwaway HOME, repo and stub commands."""
from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from datetime import datetime, timedelta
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
    # macOS-only tools, stubbed so the tests also run on the Linux CI runner.
    _stub(stubs / "plutil", "exit 0\n")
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
    runner = home / "Library" / "Application Support" / "MGAWowRefresh" / "run.sh"
    holder = subprocess.Popen(["bash", "-c", 'exec -a "$1" sleep 30', "_", str(runner)])
    try:
        (lock / "pid").write_text(str(holder.pid))
        refused = _install(env, "--apply")
        assert refused.returncode == 1 and "in progress" in refused.stderr
        assert not (stubs / "launchctl.calls").exists()
        assert _install(env, "--apply", "--force").returncode == 0
    finally:
        holder.kill()
        holder.wait()


# --- review regressions ------------------------------------------------------


def _alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


def _wait_for(path: Path, seconds: float = 20) -> str:
    deadline = time.time() + seconds
    while time.time() < deadline:
        if path.exists() and path.read_text().strip():
            return path.read_text().strip()
        time.sleep(0.1)
    pytest.fail(f"{path.name} never appeared")


def test_a_second_signal_during_cleanup_still_removes_secrets_stops_claude_and_frees_the_lock(harness: Harness) -> None:
    _with_venv(harness)
    claude_pid = harness.root / "claude.pid"
    _stub(harness.stubs / "claude", f'trap "" TERM\necho $$ > "{claude_pid}"\nwhile :; do sleep 1; done\n')
    proc = subprocess.Popen(
        ["bash", str(harness.runner), "--repo", str(harness.repo), "--state-dir", str(harness.state)],
        env=harness.env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        pid = int(_wait_for(claude_pid))
        assert harness.secret_files(), "the run copied its credentials in"
        proc.send_signal(signal.SIGTERM)
        time.sleep(0.5)
        proc.send_signal(signal.SIGTERM)
        proc.send_signal(signal.SIGINT)
        proc.wait(timeout=30)
        assert harness.secret_files() == []
        assert not (harness.state / "run.lock").exists()
        deadline = time.time() + 5
        while _alive(pid) and time.time() < deadline:
            time.sleep(0.1)
        assert not _alive(pid), "claude, which ignores TERM, was left running"
    finally:
        if proc.poll() is None:
            proc.kill()
        if claude_pid.exists() and _alive(int(claude_pid.read_text())):
            os.kill(int(claude_pid.read_text()), signal.SIGKILL)


def _hold_lock_like_a_live_run(harness: Harness) -> subprocess.Popen[bytes]:
    holder = subprocess.Popen(["bash", "-c", 'exec -a "$1" sleep 60', "_", str(harness.runner)])
    lock = harness.state / "run.lock"
    lock.mkdir(parents=True)
    (lock / "pid").write_text(str(holder.pid))
    (lock / "runner").write_text(str(harness.runner))
    return holder


def test_a_skipped_run_never_touches_the_live_runs_worktree_or_credentials(harness: Harness) -> None:
    holder = _hold_lock_like_a_live_run(harness)
    try:
        # The live run's worktree is where a run started this minute (or the next) would put its own.
        live = []
        for minutes in (0, 1):
            stamp = (datetime.now() + timedelta(minutes=minutes)).strftime("%Y%m%d-%H%M")
            app = harness.root / "repo-worktrees" / f"wow-daily-{stamp}" / APP
            (app / "scripts").mkdir(parents=True)
            (app / ".env").write_text("live")
            (app / "scripts" / ".env.r2").write_text("live")
            live.append(app)
        result = harness.run()
        assert result.returncode == 0
        assert "skipped" in (harness.state / "skipped.log").read_text()
        for app in live:
            assert (app / ".env").exists() and (app / "scripts" / ".env.r2").exists()
        assert (harness.state / "run.lock" / "pid").read_text() == str(holder.pid)
    finally:
        holder.kill()
        holder.wait()


def test_a_process_that_merely_mentions_run_sh_is_not_a_lock_holder(harness: Harness) -> None:
    _with_venv(harness)
    other = subprocess.Popen(["bash", "-c", 'exec -a "$1" sleep 60', "_", "/somewhere/else/run.sh"])
    try:
        (harness.state / "run.lock").mkdir(parents=True)
        (harness.state / "run.lock" / "pid").write_text(str(other.pid))
        assert harness.run("--dry-run").returncode == 0
        assert "done: nothing-new" in harness.log()
    finally:
        other.kill()
        other.wait()


def test_a_claude_an_earlier_run_could_not_stop_keeps_the_lock_held(harness: Harness) -> None:
    survivor = subprocess.Popen(["sleep", "60"])
    try:
        lock = harness.state / "run.lock"
        lock.mkdir(parents=True)
        (lock / "pid").write_text("999999")
        (lock / "survivor").write_text(str(survivor.pid))
        command = subprocess.run(["ps", "-p", str(survivor.pid), "-o", "command="], capture_output=True, text=True, check=True)
        (lock / "survivor.command").write_text(command.stdout.strip())
        assert harness.run().returncode == 0
        assert "could not be stopped" in (harness.state / "skipped.log").read_text()
        assert lock.is_dir()
    finally:
        survivor.kill()
        survivor.wait()


def test_install_replaces_the_runner_by_rename_so_a_running_copy_keeps_its_file() -> None:
    installer = (DAILY / "install.sh").read_text()
    assert 'cp "$HERE/run.sh" "$RUNNER.tmp"' in installer
    assert 'mv "$RUNNER.tmp" "$RUNNER"' in installer


def test_signal_handlers_ignore_further_signals_before_exiting_and_the_lock_writes_are_checked() -> None:
    runner = (DAILY / "run.sh").read_text()
    assert "trap 'trap \"\" TERM INT HUP; exit 143' TERM INT HUP" in runner
    stop_run = runner[runner.index("stop_run() {") :]
    assert stop_run.index("trap '' TERM INT HUP") < stop_run.index("exit 1")
    assert 'echo "$SELF" > "$LOCK/runner" && echo $$ > "$LOCK/pid" ||' in runner
    # The put-back takes the place with mkdir, so it can never nest the old lock inside a newer one.
    assert 'mv "$aside" "$LOCK"' not in runner
    assert 'if mkdir "$LOCK" 2> /dev/null; then cp -R "$aside/." "$LOCK/"' in runner

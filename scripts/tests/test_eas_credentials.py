"""scripts/operator/eas-credentials.sh in a throwaway clone, with a fake npm that installs a fake eas."""
import os
import pty
import shutil
import stat
import subprocess
import sys
from pathlib import Path

import pytest
from git_bash import bash_path

pytestmark = pytest.mark.skipif(sys.platform == "win32", reason="needs a pty")

SCRIPT = Path(__file__).resolve().parents[1] / "operator" / "eas-credentials.sh"
SLUG = "demoapp"

# `npm ci --prefix infra/eas-cli` leaves an eas that records where it ran and with what; `npm ci` makes node_modules.
FAKE_NPM = """#!/usr/bin/env bash
echo "npm $*" >> "$FAKE_LOG"
case "$*" in
  *--prefix*)
    mkdir -p infra/eas-cli/node_modules/.bin
    printf '#!/usr/bin/env bash\\necho "eas $PWD $*" >> "$FAKE_LOG"\\n' > infra/eas-cli/node_modules/.bin/eas
    chmod +x infra/eas-cli/node_modules/.bin/eas ;;
  *) mkdir -p node_modules ;;
esac
"""


def git(cwd: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def commit_checkout(tmp_path: Path, with_targets: bool = True) -> Path:
    origin = tmp_path / "origin.git"
    git(tmp_path, "init", "-q", "--bare", "-b", "main", str(origin))
    repo = tmp_path / "repo"
    git(tmp_path, "clone", "-q", str(origin), str(repo))
    git(repo, "config", "user.email", "t@example.com")
    git(repo, "config", "user.name", "T")
    script = repo / "scripts" / "operator" / "eas-credentials.sh"
    script.parent.mkdir(parents=True)
    shutil.copy(SCRIPT, script)
    mobile = repo / "apps" / SLUG / "mobile"
    write(mobile / "app.json", '{"expo": {"ios": {"bundleIdentifier": "org.example.demoapp", "entitlements": {"com.apple.security.application-groups": ["group.org.example.demoapp"]}}}}')
    if with_targets:
        write(mobile / "targets" / "widget" / "expo-target.config.js", 'module.exports = { bundleIdentifier: ".widget" };\n')
        write(mobile / "targets" / "share" / "expo-target.config.js", 'module.exports = { bundleIdentifier: ".share", entitlements: { "com.apple.security.application-groups": ["group.org.example.demoapp"] } };\n')
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "init")
    git(repo, "push", "-q", "origin", "main")
    return repo


def advance_origin(tmp_path: Path) -> None:
    other = tmp_path / "other"
    git(tmp_path, "clone", "-q", str(tmp_path / "origin.git"), str(other))
    git(other, "config", "user.email", "t@example.com")
    git(other, "config", "user.name", "T")
    write(other / "newer.txt", "x")
    git(other, "add", "-A")
    git(other, "commit", "-q", "-m", "newer")
    git(other, "push", "-q", "origin", "main")


def run(repo: Path, tmp_path: Path, tty: bool, *args: str) -> tuple[int, str, str]:
    """Returns (exit code, terminal output, fake-tool log). With tty, the script's stdin is a pty and it sees a terminal."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    npm = bin_dir / "npm"
    npm.write_text(FAKE_NPM, newline="\n")
    npm.chmod(npm.stat().st_mode | stat.S_IEXEC)
    log = tmp_path / "log"
    log.touch()
    env = {**os.environ, "FAKE_LOG": str(log), "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}"}
    command = [bash_path(), str(repo / "scripts" / "operator" / "eas-credentials.sh"), *(args or (SLUG,))]
    if not tty:
        done = subprocess.run(command, cwd=repo, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True)
        return done.returncode, done.stdout + done.stderr, log.read_text()
    master, slave = pty.openpty()
    try:
        done = subprocess.run(command, cwd=repo, env=env, stdin=slave, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    finally:
        os.close(slave)
        os.close(master)
    return done.returncode, done.stdout, log.read_text()


def test_refuses_without_a_terminal_and_explains_the_bang_prefix(tmp_path: Path) -> None:
    code, out, log = run(commit_checkout(tmp_path), tmp_path, tty=False)
    assert code == 1
    assert "'!' prefix" in out
    assert "Terminal.app" in out
    assert log == ""


def test_refuses_when_behind_origin_with_the_exact_fix(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path)
    advance_origin(tmp_path)
    code, out, log = run(repo, tmp_path, tty=True)
    assert code == 1
    assert "1 commit(s) behind" in out
    assert "git pull --ff-only" in out
    assert log == ""


def test_refuses_off_main(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path)
    git(repo, "switch", "-q", "-c", "feature/x")
    code, out, log = run(repo, tmp_path, tty=True)
    assert code == 1
    assert "git switch main" in out
    assert log == ""


def test_refuses_an_unknown_app(tmp_path: Path) -> None:
    code, out, _log = run(commit_checkout(tmp_path), tmp_path, True, "nope")
    assert code == 1
    assert "apps/nope/mobile does not exist" in out


def test_happy_path_prints_the_answers_and_runs_the_locked_eas_from_the_mobile_folder(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path)
    code, out, log = run(repo, tmp_path, tty=True)
    assert code == 0, out
    for expected in ("production", "REUSE", "org.example.demoapp", "org.example.demoapp.widget", "org.example.demoapp.share", "group.org.example.demoapp"):
        assert expected in out
    assert out.count("group.org.example.demoapp") == 1
    assert log.splitlines() == [
        "npm ci --prefix infra/eas-cli --ignore-scripts",
        "npm ci",
        f"eas {repo.resolve() / 'apps' / SLUG / 'mobile'} credentials --platform ios",
    ]


def test_an_app_without_native_targets_skips_the_root_install(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path, with_targets=False)
    code, out, log = run(repo, tmp_path, tty=True)
    assert code == 0, out
    assert "npm ci\n" not in log
    assert "org.example.demoapp.widget" not in out


def test_refuses_when_ahead_of_origin_and_says_to_push(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path)
    write(repo / "local.txt", "x")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "local")
    code, out, log = run(repo, tmp_path, tty=True)
    assert code == 1
    assert "1 commit(s) that origin/main does not" in out
    assert "git push" in out
    assert log == ""


def test_refuses_in_a_linked_worktree(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path)
    linked = tmp_path / "linked"
    git(repo, "worktree", "add", "-q", "-b", "feature/x", str(linked))
    code, out, log = run(linked, tmp_path, tty=True)
    assert code == 1
    assert "linked worktree" in out
    assert log == ""


def test_a_missing_bundle_identifier_gets_the_friendly_message(tmp_path: Path) -> None:
    repo = commit_checkout(tmp_path)
    write(repo / "apps" / SLUG / "mobile" / "app.json", '{"expo": {"ios": {}}}')
    git(repo, "commit", "-q", "-am", "no bundle id")
    git(repo, "push", "-q", "origin", "main")
    code, out, _log = run(repo, tmp_path, tty=True)
    assert code == 1
    assert "has no ios.bundleIdentifier" in out

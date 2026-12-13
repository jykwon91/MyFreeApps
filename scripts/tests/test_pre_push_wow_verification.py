"""The pre-push hook's WoW verification check, pushed for real against a throwaway repo."""
import os
import shlex
import shutil
import stat
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
APP = Path("apps/mygamingassistant")
DATA = APP / "api-client/src/wow/data/items.json"
TEST_FILE = APP / "backend/tests/test_wow_verification_manifests.py"

# Stands in for the real manifest test: it passes only while the data says "checked".
FAKE_TEST = """from pathlib import Path

def test_data_is_checked():
    assert (Path(__file__).parents[2] / "api-client/src/wow/data/items.json").read_text().strip() == "checked"
"""

# Runs `uv run ... python -m pytest ...` with this interpreter, so the test needs no uv. The hook's
# other check, `uv lock --check`, passes.
FAKE_UV = """#!/bin/sh
[ "$1" = run ] || exit 0
while [ "$1" != python ]; do shift; done
shift
exec {python} "$@"
"""


def environment(tmp_path: Path) -> dict[str, str]:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env["PATH"] = f"{tmp_path / 'bin'}{os.pathsep}{env['PATH']}"
    # Keep the developer's own git config (hooksPath among it) out of the throwaway repo.
    env["GIT_CONFIG_GLOBAL"] = os.devnull
    return env


def git(repo: Path, tmp_path: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["git", *args], cwd=repo, env=environment(tmp_path), capture_output=True, text=True, check=check)


def commit(repo: Path, tmp_path: Path, path: Path, content: str) -> None:
    (repo / path).parent.mkdir(parents=True, exist_ok=True)
    (repo / path).write_text(content, newline="\n")
    git(repo, tmp_path, "add", str(path))
    git(repo, tmp_path, "commit", "-q", "-m", path.name)


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    uv = bin_dir / "uv"
    uv.write_text(FAKE_UV.format(python=shlex.quote(Path(sys.executable).as_posix())), newline="\n")
    uv.chmod(uv.stat().st_mode | stat.S_IEXEC)

    origin = tmp_path / "origin.git"
    git(tmp_path, tmp_path, "init", "-q", "--bare", "-b", "main", str(origin))
    repo = tmp_path / "repo"
    git(tmp_path, tmp_path, "clone", "-q", str(origin), str(repo))
    git(repo, tmp_path, "config", "user.email", "test@example.com")
    git(repo, tmp_path, "config", "user.name", "Test")
    for folder in (".githooks", "scripts/hooks"):
        shutil.copytree(ROOT / folder, repo / folder)
    shutil.copy(ROOT / "scripts" / "install-hooks.sh", repo / "scripts")
    (repo / APP / "backend/scripts").mkdir(parents=True)
    for name in ("scripts/wow_paths.py", "pyproject.toml", "uv.lock"):
        (repo / APP / "backend" / name).write_text("")
    git(repo, tmp_path, "add", "-A")
    commit(repo, tmp_path, TEST_FILE, FAKE_TEST)
    commit(repo, tmp_path, DATA, "checked")
    git(repo, tmp_path, "push", "-q", "origin", "HEAD:main")
    git(repo, tmp_path, "checkout", "-q", "-b", "feature/x")
    subprocess.run(["bash", "scripts/install-hooks.sh"], cwd=repo, env=environment(tmp_path), check=True, capture_output=True)
    return repo


def push(repo: Path, tmp_path: Path) -> subprocess.CompletedProcess[str]:
    return git(repo, tmp_path, "push", "origin", "feature/x", check=False)


def test_unchecked_data_is_refused(repo: Path, tmp_path: Path) -> None:
    commit(repo, tmp_path, DATA, "regenerated")
    out = push(repo, tmp_path)
    assert out.returncode != 0
    assert "scripts.wow_verify.build" in out.stdout + out.stderr


def test_checked_data_is_pushed(repo: Path, tmp_path: Path) -> None:
    commit(repo, tmp_path, DATA, "checked\n")
    out = push(repo, tmp_path)
    assert out.returncode == 0, out.stderr
    assert "1 passed" in out.stdout + out.stderr


def test_it_is_the_pushed_commit_that_is_checked(repo: Path, tmp_path: Path) -> None:
    commit(repo, tmp_path, DATA, "regenerated")
    (repo / DATA).write_text("checked")  # fixed on disk, never committed
    assert push(repo, tmp_path).returncode != 0


def test_other_changes_do_not_run_it(repo: Path, tmp_path: Path) -> None:
    commit(repo, tmp_path, Path("README.md"), "hello")
    out = push(repo, tmp_path)
    assert out.returncode == 0, out.stderr
    assert "passed in" not in out.stdout + out.stderr


def test_the_hook_still_runs_when_hooks_path_points_at_git_hooks(repo: Path, tmp_path: Path) -> None:
    git(repo, tmp_path, "config", "core.hooksPath", str(repo / ".git" / "hooks"))
    commit(repo, tmp_path, DATA, "regenerated")
    assert push(repo, tmp_path).returncode != 0


def test_install_leaves_someone_elses_hook_alone(repo: Path, tmp_path: Path) -> None:
    hook = repo / ".git" / "hooks" / "pre-push"
    hook.write_text("#!/bin/sh\nexit 0\n", newline="\n")
    out = subprocess.run(["bash", "scripts/install-hooks.sh"], cwd=repo, env=environment(tmp_path), capture_output=True, text=True)
    assert out.returncode != 0
    assert hook.read_text() == "#!/bin/sh\nexit 0\n"

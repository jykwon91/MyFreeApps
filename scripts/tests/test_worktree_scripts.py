"""scripts/agent/worktree-new.sh and worktree-remove.sh against a throwaway repo with an npm workspace."""
import json
import os
import stat
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
NEW = ROOT / "scripts" / "agent" / "worktree-new.sh"
REMOVE = ROOT / "scripts" / "agent" / "worktree-remove.sh"

# Removing asks gh whether the branch's PR merged; this one never has.
FAKE_GH = "#!/usr/bin/env bash\necho 0\n"


def git(cwd: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


@pytest.fixture
def main_checkout(tmp_path: Path) -> Path:
    """A clone of a bare origin with one workspace package, installed: node_modules links it, and holds a dependency."""
    origin = tmp_path / "origin.git"
    git(tmp_path, "init", "-q", "--bare", "-b", "main", str(origin))
    main = tmp_path / "repo"
    git(tmp_path, "clone", "-q", str(origin), str(main))
    git(main, "config", "user.email", "test@example.com")
    git(main, "config", "user.name", "Test")
    (main / "packages" / "shared").mkdir(parents=True)
    (main / "packages" / "shared" / "index.js").write_text("module.exports = 'main';\n")
    (main / "package.json").write_text(json.dumps({"workspaces": ["packages/shared"]}))
    (main / ".gitignore").write_text("node_modules\n")
    git(main, "add", "-A")
    git(main, "commit", "-q", "-m", "init")
    git(main, "push", "-q", "origin", "main")

    nm = main / "node_modules"
    (nm / "left-pad").mkdir(parents=True)
    (nm / "left-pad" / "index.js").write_text("module.exports = 'pad';\n")
    (nm / "@platform" / "other").mkdir(parents=True)
    (nm / ".bin").mkdir()
    (nm / "@platform" / "shared").symlink_to(Path("../../packages/shared"))
    lock = {"packages": {"node_modules/@platform/shared": {"resolved": "packages/shared", "link": True}, "node_modules/left-pad": {}}}
    (nm / ".package-lock.json").write_text(json.dumps(lock))
    return main


def run(main: Path, tmp_path: Path, script: Path, *args: str) -> subprocess.CompletedProcess[str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    gh = bin_dir / "gh"
    gh.write_text(FAKE_GH, newline="\n")
    gh.chmod(gh.stat().st_mode | stat.S_IEXEC)
    env = {**os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}"}
    return subprocess.run(["bash", str(script), *args], cwd=main, env=env, capture_output=True, text=True)


def test_workspace_packages_resolve_to_the_worktrees_own_copy(main_checkout: Path, tmp_path: Path) -> None:
    out = run(main_checkout, tmp_path, NEW, "wt", "feature/wt")
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    (dest / "packages" / "shared" / "index.js").write_text("module.exports = 'branch';\n")

    nm = dest / "node_modules"
    assert (nm / "@platform" / "shared").resolve() == (dest / "packages" / "shared").resolve()
    assert (nm / "@platform" / "shared" / "index.js").read_text() == "module.exports = 'branch';\n"
    assert (nm / "left-pad").resolve() == (main_checkout / "node_modules" / "left-pad").resolve()
    assert (nm / "@platform" / "other").resolve() == (main_checkout / "node_modules" / "@platform" / "other").resolve()
    assert (nm / ".bin").resolve() == (main_checkout / "node_modules" / ".bin").resolve()


def test_removing_the_worktree_leaves_the_main_checkouts_node_modules_alone(main_checkout: Path, tmp_path: Path) -> None:
    dest = Path(run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1])

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    nm = main_checkout / "node_modules"
    assert (nm / "left-pad" / "index.js").read_text() == "module.exports = 'pad';\n"
    assert (nm / "@platform" / "other").is_dir()
    assert (nm / "@platform" / "shared" / "index.js").read_text() == "module.exports = 'main';\n"
    assert (nm / ".package-lock.json").is_file()

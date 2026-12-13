"""scripts/agent/worktree-new.sh and worktree-remove.sh against a throwaway repo with an npm workspace."""
import json
import os
import stat
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest
from dir_links import is_link, link_dir
from git_bash import bash_path

ROOT = Path(__file__).resolve().parents[2]
NEW = ROOT / "scripts" / "agent" / "worktree-new.sh"
REMOVE = ROOT / "scripts" / "agent" / "worktree-remove.sh"

BASH = bash_path()

# Removing asks gh whether the branch's PR merged; this one never has.
FAKE_GH = "#!/usr/bin/env bash\necho 0\n"


def git(cwd: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


def make_checkout(tmp_path: Path, with_workspace: bool = True) -> Path:
    """A clone of a bare origin with one workspace package, installed: node_modules links it, and holds a dependency."""
    origin = tmp_path / "origin.git"
    git(tmp_path, "init", "-q", "--bare", "-b", "main", str(origin))
    main = tmp_path / "repo"
    git(tmp_path, "clone", "-q", str(origin), str(main))
    git(main, "config", "user.email", "test@example.com")
    git(main, "config", "user.name", "Test")
    (main / "packages" / "shared").mkdir(parents=True)
    (main / "packages" / "shared" / "index.js").write_text("module.exports = 'main';\n")
    (main / "packages" / "shared" / "package.json").write_text("{}")
    (main / "package.json").write_text(json.dumps({"workspaces": ["packages/shared"]}))
    (main / ".gitignore").write_text("node_modules\n")
    git(main, "add", "-A")
    git(main, "commit", "-q", "-m", "init")
    git(main, "push", "-q", "origin", "main")

    nm = main / "node_modules"
    (nm / "left-pad").mkdir(parents=True)
    (nm / "left-pad" / "index.js").write_text("module.exports = 'pad';\n")
    (nm / "@platform" / "other").mkdir(parents=True)
    (nm / "@empty").mkdir()
    (nm / ".bin").mkdir()
    (main / "packages" / "shared" / "node_modules" / "dep").mkdir(parents=True)
    lock: dict[str, dict[str, object]] = {"node_modules/left-pad": {}}
    if with_workspace:
        link_dir(nm / "@platform" / "shared", Path("../../packages/shared"))
        lock["node_modules/@platform/shared"] = {"resolved": "packages/shared", "link": True}
    (nm / ".package-lock.json").write_text(json.dumps({"packages": lock}))
    return main


@pytest.fixture
def main_checkout(tmp_path: Path) -> Path:
    return make_checkout(tmp_path)


def run(main: Path, tmp_path: Path, script: Path, *args: str) -> subprocess.CompletedProcess[str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    gh = bin_dir / "gh"
    gh.write_text(FAKE_GH, newline="\n")
    gh.chmod(gh.stat().st_mode | stat.S_IEXEC)
    env = {**os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}"}
    return subprocess.run([BASH, str(script), *args], cwd=main, env=env, capture_output=True, text=True)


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


def test_a_workspace_in_a_scope_main_has_no_folder_for_still_links(tmp_path: Path) -> None:
    main = make_checkout(tmp_path)
    (main / "packages" / "client").mkdir()
    (main / "packages" / "client" / "package.json").write_text("{}")
    git(main, "add", "-A")
    git(main, "commit", "-q", "-m", "client")
    git(main, "push", "-q", "origin", "main")
    lock_file = main / "node_modules" / ".package-lock.json"
    lock = json.loads(lock_file.read_text())
    lock["packages"]["node_modules/@newapp/client"] = {"resolved": "packages/client", "link": True}
    lock_file.write_text(json.dumps(lock))

    out = run(main, tmp_path, NEW, "wt", "feature/wt")
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    assert (dest / "node_modules" / "@newapp" / "client").resolve() == (dest / "packages" / "client").resolve()
    assert (dest / "packages" / "shared" / "node_modules" / "dep").exists()

    out = run(main, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    assert (main / "packages" / "client" / "package.json").exists()
    assert (main / "node_modules" / "left-pad" / "index.js").exists()
    assert (main / "packages" / "shared" / "node_modules" / "dep").is_dir()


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


def test_a_repo_with_no_workspace_packages_still_gets_a_worktree(tmp_path: Path) -> None:
    main = make_checkout(tmp_path, with_workspace=False)
    out = run(main, tmp_path, NEW, "wt", "feature/wt")
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    assert is_link(dest / "node_modules" / "left-pad")
    assert is_link(dest / "node_modules" / "@platform")


def test_the_worktree_gets_a_real_root_node_modules_and_links_the_rest(main_checkout: Path, tmp_path: Path) -> None:
    dest = Path(run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1])
    nm = dest / "node_modules"
    assert nm.is_dir() and not is_link(nm)
    assert (nm / "@platform").is_dir() and not is_link(nm / "@platform")
    assert not (nm / "@platform" / "*").exists()
    assert (dest / "packages" / "shared" / "node_modules").resolve() == (main_checkout / "packages" / "shared" / "node_modules").resolve()


def test_a_lockfile_link_outside_the_repo_stops_before_creating_the_worktree(main_checkout: Path, tmp_path: Path) -> None:
    lock_file = main_checkout / "node_modules" / ".package-lock.json"
    lock_file.write_text(json.dumps({"packages": {"node_modules/evil": {"resolved": "../elsewhere", "link": True}}}))
    out = run(main_checkout, tmp_path, NEW, "wt", "feature/wt")
    assert out.returncode != 0
    assert "links outside the repo" in out.stderr
    assert not (main_checkout.parent / "repo-worktrees" / "wt").exists()


def test_remove_refuses_the_main_checkout(main_checkout: Path, tmp_path: Path) -> None:
    out = run(main_checkout, tmp_path, REMOVE, str(main_checkout))
    assert out.returncode != 0
    assert "main checkout" in out.stderr
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").exists()


def test_remove_refuses_a_folder_that_is_not_a_worktree(main_checkout: Path, tmp_path: Path) -> None:
    stray = tmp_path / "stray"
    (stray / "node_modules" / "pkg").mkdir(parents=True)
    out = run(main_checkout, tmp_path, REMOVE, str(stray))
    assert out.returncode != 0
    assert (stray / "node_modules" / "pkg").is_dir()


def test_remove_stops_at_a_real_folder_instead_of_emptying_it(main_checkout: Path, tmp_path: Path) -> None:
    dest = Path(run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1])
    (dest / "node_modules" / "real-pkg").mkdir()
    (dest / "node_modules" / "real-pkg" / "index.js").write_text("x")

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode != 0
    assert (dest / "node_modules" / "real-pkg" / "index.js").exists()


@pytest.mark.parametrize("cache", [".vite", ".vite-temp"])
def test_remove_deletes_a_tool_cache_vite_left_in_the_worktree(main_checkout: Path, tmp_path: Path, cache: str) -> None:
    dest = Path(run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1])
    (dest / "node_modules" / cache / "deps").mkdir(parents=True)
    (dest / "node_modules" / cache / "deps" / "chunk.js").write_text("x")

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").exists()


def test_a_linked_tool_cache_is_unlinked_not_emptied(main_checkout: Path, tmp_path: Path) -> None:
    dest = Path(run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1])
    target = main_checkout / "node_modules" / ".vite"
    (target / "deps").mkdir(parents=True)
    (target / "deps" / "chunk.js").write_text("x")
    link_dir(dest / "node_modules" / ".vite", target)

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert (target / "deps" / "chunk.js").exists()


def test_remove_still_handles_an_old_worktree_whose_node_modules_is_one_link(main_checkout: Path, tmp_path: Path) -> None:
    dest = main_checkout.parent / "repo-worktrees" / "old"
    git(main_checkout, "worktree", "add", "-q", "-b", "feature/old", str(dest))
    link_dir(dest / "node_modules", main_checkout / "node_modules")

    out = run(main_checkout, tmp_path, REMOVE, "old")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").exists()


def test_npm_in_a_linked_worktree_cannot_rewrite_the_main_checkouts_lockfile(main_checkout: Path, tmp_path: Path) -> None:
    """npm rewrites node_modules/.package-lock.json even with --package-lock-only."""
    dest = Path(run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1])
    copy = dest / "node_modules" / ".package-lock.json"
    assert copy.is_file() and not copy.is_symlink()
    before = (main_checkout / "node_modules" / ".package-lock.json").read_text()
    copy.write_text("{}")
    assert (main_checkout / "node_modules" / ".package-lock.json").read_text() == before


# Records its arguments and installs as `npm ci` would: real packages, and the workspace as a link.
FAKE_NPM = """#!/usr/bin/env bash
echo "$*" >> "$NPM_LOG"
rm -rf node_modules
mkdir -p node_modules/left-pad node_modules/@platform
echo "module.exports = 'own';" > node_modules/left-pad/index.js
ln -s ../../packages/shared node_modules/@platform/shared
"""


@pytest.fixture
def fake_npm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Callable[[str], None]:
    """Puts an npm on run()'s PATH that logs its arguments to tmp_path/npm.log."""
    monkeypatch.setenv("NPM_LOG", str(tmp_path / "npm.log"))

    def install(script: str = FAKE_NPM) -> None:
        bin_dir = tmp_path / "bin"
        bin_dir.mkdir(exist_ok=True)
        fake = bin_dir / "npm"
        fake.write_text(script, newline="\n")
        fake.chmod(fake.stat().st_mode | stat.S_IEXEC)

    return install


def test_install_gives_the_worktree_its_own_packages_and_removes_cleanly(
    main_checkout: Path, tmp_path: Path, fake_npm: Callable[[str], None]
) -> None:
    fake_npm(FAKE_NPM)
    out = run(main_checkout, tmp_path, NEW, "wt", "feature/wt", "--install")
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    assert (tmp_path / "npm.log").read_text() == "ci --no-audit --no-fund\n"
    assert subprocess.run(["git", "branch", "--show-current"], cwd=dest, capture_output=True, text=True).stdout.strip() == "feature/wt"
    nm = dest / "node_modules"
    assert not is_link(nm) and not is_link(nm / "left-pad")
    assert (nm / "left-pad" / "index.js").read_text() == "module.exports = 'own';\n"
    assert not (dest / "packages" / "shared" / "node_modules").exists()

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").read_text() == "module.exports = 'pad';\n"
    assert (main_checkout / "packages" / "shared" / "index.js").exists()


def test_a_failed_install_says_so_and_the_worktree_still_removes(
    main_checkout: Path, tmp_path: Path, fake_npm: Callable[[str], None]
) -> None:
    fake_npm(FAKE_NPM + "exit 1\n")
    out = run(main_checkout, tmp_path, NEW, "wt", "--install")
    assert out.returncode == 1
    assert "npm ci failed" in out.stderr
    dest = main_checkout.parent / "repo-worktrees" / "wt"
    assert run(main_checkout, tmp_path, REMOVE, "wt").returncode == 0
    assert not dest.exists()
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").exists()


def test_install_first_and_npm_ci_run_again_still_remove_cleanly(
    main_checkout: Path, tmp_path: Path, fake_npm: Callable[[str], None]
) -> None:
    """`npm ci` empties node_modules, so what marks an install of its own can't live there."""
    fake_npm(FAKE_NPM)
    out = run(main_checkout, tmp_path, NEW, "--install", "wt")
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    assert subprocess.run(["git", "branch", "--show-current"], cwd=dest, capture_output=True, text=True).stdout.strip() == "feature/wt"
    subprocess.run([BASH, str(tmp_path / "bin" / "npm"), "ci"], cwd=dest, env={**os.environ}, check=True)

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").read_text() == "module.exports = 'pad';\n"


@pytest.mark.parametrize("args", [(), ("--instal", "wt"), ("wt", "feature/wt", "extra")])
def test_bad_arguments_print_the_usage_and_create_nothing(main_checkout: Path, tmp_path: Path, args: tuple[str, ...]) -> None:
    out = run(main_checkout, tmp_path, NEW, *args)
    assert out.returncode == 2
    assert "usage: worktree-new.sh" in out.stderr
    assert not (main_checkout.parent / "repo-worktrees").exists()


def test_install_ignores_the_main_checkouts_lockfile(
    main_checkout: Path, tmp_path: Path, fake_npm: Callable[[str], None]
) -> None:
    fake_npm(FAKE_NPM)
    (main_checkout / "node_modules" / ".package-lock.json").write_text("not json")
    out = run(main_checkout, tmp_path, NEW, "wt", "--install")
    assert out.returncode == 0, out.stderr


def test_remove_takes_the_path_new_printed_and_refuses_a_folder_inside_the_worktree(
    main_checkout: Path, tmp_path: Path
) -> None:
    printed = run(main_checkout, tmp_path, NEW, "wt", "feature/wt").stdout.strip().splitlines()[-1]
    dest = Path(printed)

    out = run(main_checkout, tmp_path, REMOVE, str(dest / "packages"))
    assert out.returncode != 0
    assert dest.is_dir()

    out = run(main_checkout, tmp_path, REMOVE, printed)
    assert out.returncode == 0, out.stderr
    assert not dest.exists()


def beyond_windows_path_limit(path: Path) -> Path:
    """The same path in the form Windows accepts past 260 characters."""
    return Path(f"\\\\?\\{path}") if sys.platform == "win32" else path


@pytest.mark.parametrize("install", [False, True])
def test_remove_deletes_files_whose_paths_are_too_long_for_windows(
    main_checkout: Path, tmp_path: Path, fake_npm: Callable[[str], None], install: bool
) -> None:
    fake_npm(FAKE_NPM)
    git(main_checkout, "config", "core.longpaths", "false")  # whatever this machine's own config says
    flags = ["--install"] if install else []
    out = run(main_checkout, tmp_path, NEW, "wt", "feature/wt", *flags)
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    # A linked worktree's node_modules holds only links, so there it's another untracked folder.
    deep = dest / ("node_modules" if install else "build")
    for _ in range(6):
        deep = deep / ("d" * 50)
    beyond_windows_path_limit(deep).mkdir(parents=True)
    beyond_windows_path_limit(deep / "index.js").write_text("x")

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not beyond_windows_path_limit(dest).exists()
    assert (main_checkout / "node_modules" / "left-pad" / "index.js").exists()


def test_removing_an_installed_worktree_deletes_its_links_without_following_them(
    main_checkout: Path, tmp_path: Path, fake_npm: Callable[[str], None]
) -> None:
    fake_npm(FAKE_NPM)
    out = run(main_checkout, tmp_path, NEW, "wt", "--install")
    assert out.returncode == 0, out.stderr
    dest = Path(out.stdout.strip().splitlines()[-1])
    nm = dest / "node_modules"
    # As npm links a workspace, plus one link out of the worktree and one whose folder is gone.
    for name in ("own", "outside", "broken"):
        (nm / name).mkdir()
    link_dir(nm / "own" / "link", dest / "packages" / "shared")
    link_dir(nm / "outside" / "link", main_checkout / "packages" / "shared")
    (tmp_path / "gone").mkdir()
    link_dir(nm / "broken" / "link", tmp_path / "gone")
    (tmp_path / "gone").rmdir()

    out = run(main_checkout, tmp_path, REMOVE, "wt")
    assert out.returncode == 0, out.stderr
    assert not dest.exists()
    assert (main_checkout / "packages" / "shared" / "index.js").exists()
    assert (main_checkout / "packages" / "shared" / "node_modules" / "dep").is_dir()


def test_a_main_checkout_without_an_install_says_what_to_do(main_checkout: Path, tmp_path: Path) -> None:
    """Vite alone can leave a node_modules holding only its cache."""
    (main_checkout / "node_modules" / ".package-lock.json").unlink()
    out = run(main_checkout, tmp_path, NEW, "wt", "feature/wt")
    assert out.returncode == 1
    assert "npm ci" in out.stderr and "--install" in out.stderr
    assert not (main_checkout.parent / "repo-worktrees" / "wt").exists()

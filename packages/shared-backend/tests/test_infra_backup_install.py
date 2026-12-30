"""infra/backup/install.sh, with systemd and cron replaced by stand-ins."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

import pytest

from tests.backup_harness import BACKUP_SCRIPTS, bash_path, require_linux_userland, script_path

_SHIMS = {
    "id": "#!/usr/bin/env bash\necho 0\n",
    "systemctl": """#!/usr/bin/env bash
echo "systemctl $*" >> "$SHIM_LOG"
[ "$1" = start ] || exit 0
[[ " ${FAILING_UNITS:-} " != *" $2 "* ]] || exit 1
# What a backup run leaves behind: the app's folder.
app="${2#*@}"
mkdir -p "$FAKE_BACKUPS/${app%.service}"
""",
    **{tool: "#!/usr/bin/env bash\nexit 0\n" for tool in ("docker", "rclone", "curl", "flock")},
}


class InstallServer:
    """A /srv/myfreeapps, /etc and backup folder under a temporary directory."""

    def __init__(self, root: Path) -> None:
        self.repo = root / "srv"
        self.cron = root / "cron.d" / "mybookkeeper-backup"
        self.units = root / "systemd"
        self.backups = root / "backups"
        self.log = root / "shim.log"
        self.config = root / "backup.env"
        self._shims = root / "shims"
        for folder in (self.cron.parent, self.units, self._shims):
            folder.mkdir(parents=True)
        shutil.copytree(BACKUP_SCRIPTS, self.repo / "infra" / "backup")
        # The script's fixed server paths, pointed into the temporary directory.
        script = self.repo / "infra" / "backup" / "install.sh"
        text = script.read_text(encoding="utf-8")
        for real, fake in (
            ('[ "$REPO_ROOT" = /srv/myfreeapps ]', "true"),
            ("/etc/cron.d/mybookkeeper-backup", self.cron.as_posix()),
            ("/etc/systemd/system/", f"{self.units.as_posix()}/"),
        ):
            assert real in text
            text = text.replace(real, fake)
        script.write_text(text, encoding="utf-8", newline="\n")
        for name, body in _SHIMS.items():
            shim = self._shims / name
            shim.write_text(body, newline="\n")
            shim.chmod(0o755)
        self.config.write_text(
            f"BACKUP_ROOT={self.backups.as_posix()}\nBACKUP_REMOTE=none\nBACKUP_PING_URL=none\n", newline="\n",
        )

    def add_app(self, name: str, *, postgres: bool = True, app_yaml: str = "") -> None:
        folder = self.repo / "apps" / name
        folder.mkdir(parents=True)
        service = "postgres" if postgres else "api"
        (folder / "docker-compose.yml").write_text(f"services:\n  {service}:\n    image: x\n", newline="\n")
        (folder / "app.yaml").write_text(f"app_slug: {name}\n{app_yaml}", newline="\n")

    def install(self, *apps: str, failing: str = "") -> subprocess.CompletedProcess[str]:
        env = {
            **os.environ,
            "PATH": script_path() or os.environ.get("PATH", ""),
            "BACKUP_CONFIG": self.config.as_posix(),
            "SHIM_LOG": self.log.as_posix(),
            "FAKE_BACKUPS": self.backups.as_posix(),
            "FAILING_UNITS": f"myfreeapps-backup@{failing}.service" if failing else "",
        }
        prelude = 'PATH="$(cd "$1" && pwd):$PATH"; shift; exec bash "$@"'
        return subprocess.run(
            [
                bash_path(), "-c", prelude, "run", self._shims.as_posix(),
                (self.repo / "infra" / "backup" / "install.sh").as_posix(), *apps,
            ],
            env=env, capture_output=True, text=True, timeout=120,
        )

    def enabled(self) -> list[str]:
        prefix = "systemctl enable --now myfreeapps-backup@"
        return [
            line.removeprefix(prefix).removesuffix(".timer")
            for line in self.log.read_text().splitlines()
            if line.startswith(prefix)
        ]


@pytest.fixture
def server(tmp_path: Path) -> InstallServer:
    require_linux_userland()
    made = InstallServer(tmp_path)
    made.add_app("mybookkeeper")
    made.add_app("otherapp")
    made.cron.write_text("0 3 * * * root /usr/local/sbin/mybookkeeper-backup\n", newline="\n")
    return made


def test_with_no_apps_named_every_deployed_app_with_a_database_is_installed(server: InstallServer) -> None:
    server.add_app("nodatabase", postgres=False)
    server.add_app("undeployed", app_yaml="backup: false\n")

    done = server.install()

    assert done.returncode == 0, done.stdout + done.stderr
    assert server.enabled() == ["mybookkeeper", "otherapp"]


def test_installing_mybookkeeper_retires_the_old_cron_and_keeps_a_copy(server: InstallServer) -> None:
    done = server.install("mybookkeeper")

    assert done.returncode == 0, done.stdout + done.stderr
    assert not server.cron.exists()
    kept = server.backups / "mybookkeeper" / "retired-legacy-cron"
    assert "mybookkeeper-backup" in kept.read_text()
    assert server.install("mybookkeeper").returncode == 0


def test_the_old_cron_stays_until_its_replacement_works(server: InstallServer) -> None:
    done = server.install(failing="mybookkeeper")

    assert done.returncode != 0
    assert server.cron.exists()
    assert server.enabled() == ["otherapp"]
    assert "NOT on for: mybookkeeper" in done.stderr


def test_installing_another_app_leaves_the_old_cron(server: InstallServer) -> None:
    assert server.install("otherapp").returncode == 0

    assert server.cron.exists()

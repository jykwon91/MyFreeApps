"""Runs infra/backup/ scripts against a throwaway server layout.

Postgres, ``pg_dump``/``pg_restore`` and ``rclone`` are real. ``docker`` is a
stand-in that runs the client on this machine instead of in the app's container
(or, where BACKUP_TEST_POSTGRES_CONTAINER names the database's own container, in
that one, so the client matches the server as it does in production),
``curl`` records what would have been pinged, and the bucket behind ``src:`` is
a local folder.
"""

from __future__ import annotations

import functools
import os
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Final
from urllib.parse import unquote, urlsplit

import pytest

REPO_ROOT: Final = Path(__file__).resolve().parents[3]
BACKUP_SCRIPTS: Final = REPO_ROOT / "infra" / "backup"
BUCKET: Final = "uploads-bucket"

_DOCKER_SHIM: Final = r"""#!/usr/bin/env bash
echo "docker $*" >> "$SHIM_LOG"
case "$1" in
  ps)
    for arg in "$@"; do
      case "$arg" in
        label=com.docker.compose.service=*) echo "cid-${arg##*=}"; exit 0 ;;
      esac
    done
    printf '%s\n' 'postgres cid-postgres' 'api cid-api' 'scheduler cid-scheduler' 'caddy cid-caddy'
    ;;
  exec)
    shift
    [ "$1" = -i ] && shift
    container=$1; shift
    [ "$container" = cid-api ] && export DATABASE_URL="postgresql+asyncpg://app:pw@postgres/$SHIM_APP"
    command=$1; shift
    args=()
    while [ "$#" -gt 0 ]; do
      if [ "$1" = -U ]; then shift 2; continue; fi
      args+=("$1"); shift
    done
    if [ "$container" = cid-postgres ] && [ -n "${BACKUP_TEST_POSTGRES_CONTAINER:-}" ]; then
      exec "$REAL_DOCKER" exec -i -e PGUSER="$PGUSER" "$BACKUP_TEST_POSTGRES_CONTAINER" "$command" "${args[@]}"
    fi
    exec "$command" "${args[@]}"
    ;;
  inspect)
    echo "ghcr.io/jykwon91/myfreeapps-$SHIM_APP-backend:abc1234"
    ;;
  compose)
    echo "compose with IMAGE_TAG=${IMAGE_TAG:-unset}" >> "$SHIM_LOG"
    entrypoint=""
    while [ "$#" -gt 0 ] && [ "$1" != migrate ]; do
      [ "$1" = --entrypoint ] && entrypoint=$2
      shift
    done
    shift
    # The migrate service's own credentials, not the api's.
    export DATABASE_URL="postgresql+asyncpg://owner:pw@postgres/$SHIM_APP"
    # Unless replaced, the image's entrypoint runs first, and in most apps it
    # migrates whatever DATABASE_URL names: here, the live database.
    [ -n "$entrypoint" ] || alembic upgrade head
    exec $entrypoint "$@"
    ;;
esac
"""

_CURL_SHIM: Final = r"""#!/usr/bin/env bash
echo "ping ${!#}" >> "$SHIM_LOG"
"""

# Every timer is on and every last run succeeded, unless a test says otherwise.
_SYSTEMCTL_SHIM: Final = r"""#!/usr/bin/env bash
echo "systemctl $*" >> "$SHIM_LOG"
case "$1" in
  is-enabled) [[ " ${TIMERS_OFF:-} " != *" ${!#} "* ]] ;;
  show) echo "${UNIT_RESULT:-success}" ;;
  start) [[ " ${FAILING_UNITS:-} " != *" $2 "* ]] ;;
esac
"""

_ALEMBIC_SHIM: Final = r"""#!/usr/bin/env bash
echo "alembic $* against $DATABASE_URL" >> "$SHIM_LOG"
exit "${ALEMBIC_EXIT:-0}"
"""

# The shared MinIO encrypts at rest, so an object's ETag is not the MD5 of its
# bytes and rclone calls every transfer with the bucket corrupted unless told not
# to compare hashes.
_RCLONE_SHIM: Final = r"""#!/usr/bin/env bash
if [[ "$1" =~ ^(sync|copy)$ && " $* " == *" src:"* && " $* " != *" --ignore-checksum "* ]]; then
  echo "ERROR : corrupted on transfer: md5 hash differ" >&2
  exit 1
fi
args=()
for arg in "$@"; do
  args+=("${arg/#src:/$FAKE_BUCKETS/}")
done
exec "$REAL_RCLONE" "${args[@]}"
"""


def bash_path() -> str:
    """Git's bash on Windows: a bare ``bash`` there can be WSL's."""
    if os.name != "nt":
        return "bash"
    git = shutil.which("git")
    assert git, "git is not on PATH"
    # git.exe is in <Git>/cmd, /bin or /mingw64/bin, depending on who asks.
    for folder in Path(git).resolve().parents:
        if (folder / "bin" / "bash.exe").exists() and (folder / "cmd").is_dir():
            return str(folder / "bin" / "bash.exe")
    pytest.fail(f"no Git bash near {git}")


# The scripts run on the Linux server: bash 4+ (mapfile) and GNU date (-d). macOS ships
# bash 3.2 and BSD date, so there the harness looks for Homebrew's bash and coreutils.
_USERLAND_PROBE: Final = 'mapfile -t _ < <(echo x) && date -u -d "1 day ago" +%s'
_HOMEBREW_TOOLS: Final = (
    ("/opt/homebrew/bin", "bash"), ("/opt/homebrew/opt/coreutils/libexec/gnubin", "date"),
    ("/usr/local/bin", "bash"), ("/usr/local/opt/coreutils/libexec/gnubin", "date"),
)


def _runs_scripts(path: str) -> bool:
    bash = shutil.which("bash", path=path)
    return bool(bash) and subprocess.run(
        [bash, "-c", _USERLAND_PROBE], env={**os.environ, "PATH": path}, capture_output=True,
    ).returncode == 0


@functools.cache
def script_path() -> str | None:
    """The PATH to run the scripts under, or None when this machine has no bash 4+ and GNU date."""
    current = os.environ.get("PATH", "")
    if _runs_scripts(current):
        return current
    # Homebrew's bash and coreutils, each only if installed, ahead of the system tools.
    extra = os.pathsep.join(folder for folder, tool in _HOMEBREW_TOOLS if (Path(folder) / tool).exists())
    candidate = f"{extra}{os.pathsep}{current}"
    return candidate if extra and _runs_scripts(candidate) else None


def require_linux_userland() -> None:
    """Run the scripts for real wherever they can run; a CI runner that can't is a failure, not a skip."""
    if script_path() is not None:
        return
    reason = "needs bash 4+ (mapfile) and GNU date -d, as on the Linux server; try `brew install bash coreutils`"
    if os.environ.get("CI"):
        pytest.fail(reason)
    pytest.skip(reason)


def require_tools(tools: tuple[str, ...] = ("pg_dump", "pg_restore", "psql", "rclone")) -> None:
    require_linux_userland()
    missing = [tool for tool in tools if not shutil.which(tool)]
    if not missing:
        return
    if os.environ.get("CI"):
        pytest.fail(f"not on PATH: {missing}")
    pytest.skip(f"not on PATH: {missing}")


class BackupServer:
    """One app on a made-up server, with its own database."""

    def __init__(self, root: Path, postgres_url: str, app_suffix: str = "") -> None:
        self.app = f"bkp_{uuid.uuid4().hex[:10]}{app_suffix}"
        self.repo = root / "repo"
        self.backups = root / "backups"
        self.offsite = root / "offsite"
        self.buckets = root / "buckets"
        self.bucket = self.buckets / BUCKET
        self.log = root / "shim.log"
        self.config = root / "backup.env"
        self._shims = root / "shims"
        parts = urlsplit(postgres_url.replace("+asyncpg", "").replace("+psycopg2", ""))
        self._pg_env = {
            "PGHOST": parts.hostname or "localhost",
            "PGPORT": str(parts.port or 5432),
            "PGUSER": unquote(parts.username or "postgres"),
            "PGPASSWORD": unquote(parts.password or ""),
        }
        self._lay_out()

    def _lay_out(self) -> None:
        shutil.copytree(BACKUP_SCRIPTS, self.repo / "infra" / "backup")
        app_env = self.repo / "apps" / self.app / "backend"
        app_env.mkdir(parents=True)
        (app_env / ".env.docker").write_text(
            f"MINIO_ENDPOINT=myfreeapps-minio:9000\nMINIO_BUCKET={BUCKET}\n", newline="\n",
        )
        (self.repo / "infra" / ".env").write_text(
            "MINIO_ROOT_USER=test-user\nMINIO_ROOT_PASSWORD=pa$$word\n", newline="\n",
        )
        self.bucket.mkdir(parents=True)
        self.configure()
        self._shims.mkdir()
        shims = {
            "docker": _DOCKER_SHIM, "curl": _CURL_SHIM, "rclone": _RCLONE_SHIM,
            "alembic": _ALEMBIC_SHIM, "systemctl": _SYSTEMCTL_SHIM,
        }
        if subprocess.run([bash_path(), "-c", "command -v flock"], capture_output=True).returncode:
            shims["flock"] = "#!/usr/bin/env bash\nexit 0\n"
        for name, body in shims.items():
            shim = self._shims / name
            shim.write_text(body, newline="\n")
            shim.chmod(0o755)

    def configure(self, **overrides: str) -> None:
        settings = {
            "BACKUP_ROOT": self.backups.as_posix(),
            "BACKUP_REMOTE": self.offsite.as_posix(),
            "BACKUP_PING_URL": "https://monitor.invalid/key",
            "RCLONE_CONFIG": (self.config.parent / "rclone.conf").as_posix(),
            **overrides,
        }
        self.config.write_text("".join(f"{k}={v}\n" for k, v in settings.items()), newline="\n")

    def run(
        self, script: str, *args: str, answer: str = "", alembic_exit: int = 0,
        shim_env: dict[str, str] | None = None,
    ) -> subprocess.CompletedProcess[str]:
        env = {
            **os.environ,
            "PATH": script_path() or os.environ.get("PATH", ""),
            **self._pg_env,
            "BACKUP_CONFIG": self.config.as_posix(),
            "SHIM_LOG": self.log.as_posix(),
            "SHIM_APP": self.app,
            "ALEMBIC_EXIT": str(alembic_exit),
            "FAKE_BUCKETS": self.buckets.as_posix(),
            "REAL_DOCKER": Path(shutil.which("docker") or "docker").as_posix(),
            "REAL_RCLONE": Path(shutil.which("rclone") or "rclone").as_posix(),
            **(shim_env or {}),
        }
        # PATH is extended inside bash: Git's bash puts its own tools (curl) first.
        prelude = 'PATH="$(cd "$1" && pwd):$PATH"; shift; exec bash "$@"'
        done = subprocess.run(
            [
                bash_path(), "-c", prelude, "run",
                self._shims.as_posix(),
                (self.repo / "infra" / "backup" / script).as_posix(),
                self.app, *args,
            ],
            # Bytes: text mode on Windows would send the typed answer with a \r.
            env=env, input=answer.encode(), capture_output=True, timeout=120,
        )
        return subprocess.CompletedProcess(
            done.args, done.returncode, done.stdout.decode(errors="replace"), done.stderr.decode(errors="replace"),
        )

    def sql(self, statement: str, database: str | None = None) -> str:
        done = subprocess.run(
            ["psql", "-v", "ON_ERROR_STOP=1", "-At", "-d", database or self.app, "-c", statement],
            env={**os.environ, **self._pg_env}, capture_output=True, text=True, timeout=60,
        )
        assert done.returncode == 0, done.stderr
        return done.stdout.strip()

    def create_database(self) -> None:
        self.sql(f"CREATE DATABASE {self.app}", "postgres")

    def migrate(self) -> None:
        self.sql(
            "CREATE TABLE alembic_version (version_num text); INSERT INTO alembic_version VALUES ('abc123');"
            "CREATE TABLE notes (body text); INSERT INTO notes VALUES ('kept');",
        )

    def databases(self) -> list[str]:
        return self.sql(
            f"SELECT datname FROM pg_database WHERE datname LIKE '{self.app}%' ORDER BY 1", "postgres",
        ).splitlines()

    def drop_databases(self) -> None:
        """Only the databases this app's own name prefixes, all made by this test."""
        for name in self.databases():
            self.sql(f"DROP DATABASE {name} WITH (FORCE)", "postgres")

    def dumps(self) -> list[Path]:
        return sorted((self.backups / self.app / "db").glob("*.dump"))

    def pings(self) -> list[str]:
        if not self.log.exists():
            return []
        prefix = f"ping https://monitor.invalid/key/{self.app}-backup"
        return [
            line.removeprefix(prefix).removesuffix("?create=1")
            for line in self.log.read_text().splitlines()
            if line.startswith("ping ")
        ]

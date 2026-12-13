"""infra/logging/install.sh and deploy.sh, with the server's commands stubbed."""
from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

import pytest

LOGGING_DIR = Path(__file__).resolve().parents[2] / "infra" / "logging"
TOKEN = "f0" * 32
# Git's bash, not the WSL launcher Windows finds first.
BASH = str(Path(shutil.which("git")).parents[2] / "bin" / "bash.exe") if os.name == "nt" else "bash"

STUBS = {
    "id": "echo 0",
    "chown": "true",
    "stat": "echo 999",
    "caddy": "true",
    "openssl": f"echo {TOKEN}",
    "docker": 'echo "docker $*" >> "$CALLS"',
    "systemctl": """
echo "systemctl $*" >> "$CALLS"
case "$*" in
  *FragmentPath*) echo "$STUB_UNIT" ;;
  *DropInPaths*) ;;
esac
""",
    # Plays VictoriaLogs (returns the canary it is asked for) and the public route.
    "curl": """
for arg in "$@"; do
  case "$arg" in query=*log-search-canary-*) printf '%s' "$arg"; exit 0 ;; esac
done
case " $* " in
  *" -H "*) printf 200 ;;
  *) printf "${STUB_NO_TOKEN_STATUS:-404}" ;;
esac
""",
}


@pytest.fixture
def server(tmp_path: Path) -> dict[str, str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name, body in STUBS.items():
        stub = bin_dir / name
        stub.write_text(f"#!/usr/bin/env bash\n{body}\n", encoding="utf-8", newline="\n")
        stub.chmod(0o755)
    unit = tmp_path / "caddy.service"
    unit.write_text(
        "[Service]\nExecStart=/usr/bin/caddy run --environ --config /etc/caddy/Caddyfile\n", encoding="utf-8"
    )
    # Prepended from inside bash: Git for Windows puts its own tools ahead of an inherited PATH.
    preload = tmp_path / "preload.sh"
    preload.write_text(f'PATH="$(cd "{bin_dir.as_posix()}" && pwd):$PATH"\n', encoding="utf-8", newline="\n")
    return os.environ | {
        "BASH_ENV": preload.as_posix(),
        "CALLS": (tmp_path / "calls").as_posix(),
        "STUB_UNIT": unit.as_posix(),
        "LOGS_TOKEN_FILE": (tmp_path / "logs.env").as_posix(),
        "LOGS_DROPIN_DIR": (tmp_path / "dropin").as_posix(),
    }


def run(script: str, env: dict[str, str], *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [BASH, (LOGGING_DIR / script).as_posix(), *args], env=env, capture_output=True, text=True, timeout=120
    )


def calls(env: dict[str, str]) -> str:
    path = Path(env["CALLS"])
    return path.read_text(encoding="utf-8") if path.exists() else ""


def test_deploy_does_nothing_before_install(server: dict[str, str]) -> None:
    result = run("deploy.sh", server)
    assert result.returncode == 0 and "not installed" in result.stdout
    assert calls(server) == ""


def test_install_makes_a_token_it_never_prints_and_hands_it_to_caddy(server: dict[str, str]) -> None:
    result = run("install.sh", server)
    assert result.returncode == 0, result.stdout + result.stderr
    assert TOKEN not in result.stdout + result.stderr + calls(server)
    assert Path(server["LOGS_TOKEN_FILE"]).read_text(encoding="utf-8") == f"LOGS_QUERY_TOKEN={TOKEN}\n"
    dropin = (Path(server["LOGS_DROPIN_DIR"]) / "myfreeapps-logs.conf").read_text(encoding="utf-8")
    assert f"EnvironmentFile=-{server['LOGS_TOKEN_FILE']}\n" in dropin
    # --environ would write the token to the journal at every start.
    assert "ExecStart=\nExecStart=/usr/bin/caddy run --config /etc/caddy/Caddyfile\n" in dropin
    assert "systemctl restart caddy" in calls(server)
    assert "docker compose up -d" in calls(server)


def test_a_second_run_leaves_caddy_and_the_token_alone(server: dict[str, str]) -> None:
    assert run("install.sh", server).returncode == 0
    Path(server["CALLS"]).unlink()
    result = run("install.sh", server)
    assert result.returncode == 0 and "new query token" not in result.stdout
    assert "restart caddy" not in calls(server)


def test_rotate_restarts_caddy(server: dict[str, str]) -> None:
    assert run("install.sh", server).returncode == 0
    Path(server["CALLS"]).unlink()
    assert run("install.sh", server, "--rotate").returncode == 0
    assert "systemctl restart caddy" in calls(server)


def test_install_fails_if_the_route_answers_without_a_token(server: dict[str, str]) -> None:
    result = run("install.sh", server | {"STUB_NO_TOKEN_STATUS": "200"})
    assert result.returncode == 1 and "not 404" in result.stderr

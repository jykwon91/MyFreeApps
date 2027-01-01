"""Check the server's backups and keep one GitHub issue in step with the result.

Run daily by .github/workflows/backup-check.yml. Over SSH it runs
infra/backup/check.sh, which changes nothing, naming every app this checkout says
must have backups. Anything short of a full pass, including a server that can't
be reached, exits 1 and opens (or comments on) the issue.

The repository is public, so the issue gets only check.sh's verdict lines. SSH's
own errors name the server and stay in the run log, where Actions masks secrets
(it does not mask them in issues).

Environment: SSH_HOST, SSH_USER, SSH_PRIVATE_KEY, GH_TOKEN, and what Actions
sets (GITHUB_REPOSITORY, GITHUB_REPOSITORY_OWNER, GITHUB_SERVER_URL,
GITHUB_RUN_ID).
"""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

from monitor_issue import MonitorIssue, update_issue

REPO_ROOT = Path(__file__).resolve().parents[2]
REMOTE_CHECK = "sudo -n bash /srv/myfreeapps/infra/backup/check.sh"
SSH_TIMEOUT_SECONDS = 600
SSH_CONNECTION_FAILED = 255
ISSUE = MonitorIssue(
    label="backup-monitor",
    label_description="Opened by the Backup check",
    title="Server backups are failing",
    recovered="Every app has a good backup again.",
    what_to_do="infra/backup/README.md, 'Monitoring'.",
)


@dataclass(frozen=True)
class Result:
    ok: bool
    report: str


def expected_apps() -> list[str]:
    """The list install.sh and check.sh use (infra/backup/lib.sh)."""
    done = subprocess.run(
        ["bash", "-c", 'source infra/backup/lib.sh; expected_apps'],
        cwd=REPO_ROOT, check=True, capture_output=True, text=True,
    )
    apps = done.stdout.split()
    if not apps:
        raise RuntimeError("no app with a database found in this checkout")
    return apps


def run_check(apps: list[str]) -> Result:
    with tempfile.TemporaryDirectory() as folder:
        key = Path(folder) / "key"
        key.touch(mode=0o600)
        key.write_text(os.environ["SSH_PRIVATE_KEY"].replace("\r", "").rstrip("\n") + "\n", newline="\n")
        command = [
            "ssh", "-i", str(key),
            "-o", "BatchMode=yes",
            "-o", "ConnectTimeout=30",
            "-o", "ServerAliveInterval=30",
            # A fresh runner has no known_hosts; the deploys don't pin it either.
            "-o", "StrictHostKeyChecking=accept-new",
            "-o", f"UserKnownHostsFile={Path(folder) / 'known_hosts'}",
            f"{os.environ['SSH_USER']}@{os.environ['SSH_HOST']}",
            f"{REMOTE_CHECK} {' '.join(apps)}",
        ]
        try:
            done = subprocess.run(command, capture_output=True, text=True, timeout=SSH_TIMEOUT_SECONDS)
        except subprocess.TimeoutExpired:
            return Result(False, f"The check did not finish within {SSH_TIMEOUT_SECONDS // 60} minutes.")
    print(done.stdout, end="")
    print(done.stderr, end="", file=sys.stderr)
    return judge(apps, done.returncode, done.stdout)


def judge(apps: list[str], returncode: int, stdout: str) -> Result:
    if returncode == SSH_CONNECTION_FAILED:
        return Result(False, "The server could not be reached over SSH.")
    verdicts = [line for line in stdout.splitlines() if line.startswith(("OK ", "FAIL "))]
    passed = {line.split()[1].rstrip(":") for line in verdicts if line.startswith("OK ")}
    ok = returncode == 0 and passed >= set(apps)
    if not ok and not any(line.startswith("FAIL ") for line in verdicts):
        verdicts.append(f"The check did not complete (exit {returncode}). See the run log.")
    return Result(ok, "\n".join(verdicts))


def main() -> int:
    try:
        result = run_check(expected_apps())
    except Exception:
        # A monitor that breaks must be as loud as a failed backup.
        update_issue(ISSUE, ok=False, report="The check itself broke before it could read the server. See the run log.")
        raise
    update_issue(ISSUE, ok=result.ok, report=result.report)
    if not result.ok:
        print("::error::Not every app has a good backup.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

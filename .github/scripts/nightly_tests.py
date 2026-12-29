"""The last step of nightly.yml: fail unless every suite passed, and keep the owner's issue in
step (monitor_issue.py).

Off main it only fails: a run started on a branch says nothing about main. A pass closes the issue
only for main's current commit, so re-running an old night can't hide a newer failure.

Needs: `gh` on PATH, GH_TOKEN, NEEDS (the `needs` context as JSON), and what Actions sets
(GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF).
"""

from __future__ import annotations

import json
import os
import subprocess
import sys

from monitor_issue import MonitorIssue, update_issue

ISSUE = MonitorIssue(
    label="nightly-tests",
    label_description="Opened by the Nightly tests workflow",
    title="The nightly tests are failing on main",
    recovered="Every suite passes on main again.",
    what_to_do=(
        "open the run and read the failed jobs. main may already be deployed with this break: if the "
        "failure is real, fix or revert the pull request that caused it."
    ),
)


def failures(needs: dict[str, dict[str, object]]) -> list[str]:
    """Every job that didn't pass. A skipped suite is a failure too: nothing here may skip one."""
    return [f"{job}: {info['result']}" for job, info in sorted(needs.items()) if info["result"] != "success"]


def _main_head() -> str:
    return subprocess.run(
        ["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/commits/main", "--jq", ".sha"],
        check=True, capture_output=True, text=True,
    ).stdout.strip()


def report() -> int:
    needs = json.loads(os.environ["NEEDS"])
    failed = failures(needs)
    if os.environ["GITHUB_REF"] != "refs/heads/main":
        print("Not main: leaving the issue alone.")
    elif not failed and _main_head() != os.environ["GITHUB_SHA"]:
        print("::notice::main has moved on; this pass says nothing about a failure found since.")
    else:
        update_issue(ISSUE, ok=not failed, report="\n".join(failed) or f"{len(needs)} suites passed")
    if failed:
        print("::error::not passed: " + ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(report())

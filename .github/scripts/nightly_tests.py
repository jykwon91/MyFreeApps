"""The two steps around nightly.yml's test suites.

`plan`    writes `run=false` when a scheduled run would test the commit the last successful night
          tested. A failed night is always repeated, and so is a run started by hand.
`report`  fails unless every suite passed, and keeps the owner's issue in step (monitor_issue.py).
          Off main it only fails: a run started on a branch says nothing about main. A pass closes
          the issue only for main's current commit, so re-running an old night can't hide a new failure.

Needs: `gh` on PATH, GH_TOKEN, and what Actions sets (GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_SHA,
GITHUB_REF, GITHUB_OUTPUT). `report` also reads NEEDS, the `needs` context as JSON.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys

from monitor_issue import MonitorIssue, update_issue

WORKFLOW = "nightly.yml"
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


def should_run(event: str, sha: str, last_good_sha: str) -> bool:
    return event != "schedule" or sha != last_good_sha


def plan() -> int:
    listed = subprocess.run(
        [
            "gh", "run", "list", "--repo", os.environ["GITHUB_REPOSITORY"], "--workflow", WORKFLOW,
            "--branch", "main", "--status", "success", "--limit", "1", "--json", "headSha",
        ],
        check=True, capture_output=True, text=True,
    ).stdout
    last_good_sha = next((run["headSha"] for run in json.loads(listed)), "")
    run = should_run(os.environ["GITHUB_EVENT_NAME"], os.environ["GITHUB_SHA"], last_good_sha)
    if not run:
        print(f"::notice::main is still on {last_good_sha}, which the last good night tested; nothing to run.")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        output.write(f"run={str(run).lower()}\n")
    return 0


def failures(needs: dict[str, dict[str, object]]) -> list[str]:
    """Every job that didn't pass. A skipped suite is a failure here: only an unchanged main skips them."""
    return [f"{job}: {info['result']}" for job, info in sorted(needs.items()) if info["result"] != "success"]


def _main_head() -> str:
    return subprocess.run(
        ["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/commits/main", "--jq", ".sha"],
        check=True, capture_output=True, text=True,
    ).stdout.strip()


def report() -> int:
    needs = json.loads(os.environ["NEEDS"])
    if needs["plan"]["outputs"].get("run") == "false":
        return 0
    failed = failures(needs)
    if os.environ["GITHUB_REF"] != "refs/heads/main":
        print("Not main: leaving the issue alone.")
    elif not failed and _main_head() != os.environ["GITHUB_SHA"]:
        print("::notice::main has moved on; this pass says nothing about a failure found since.")
    else:
        update_issue(ISSUE, ok=not failed, report="\n".join(failed) or f"{len(needs) - 1} suites passed")
    if failed:
        print("::error::not passed: " + ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit({"plan": plan, "report": report}[sys.argv[1]]())

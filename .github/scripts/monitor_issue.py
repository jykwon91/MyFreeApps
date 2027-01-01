"""Keep one GitHub issue in step with a scheduled check, so a failure reaches the owner.

A failure opens an issue assigned to the repository owner, or comments on the one already open; the
next good run closes it. The repository is public, so pass only text that may be published.

Needs: `gh` on PATH, a token with `issues: write` in GH_TOKEN, and what Actions sets
(GITHUB_REPOSITORY, GITHUB_REPOSITORY_OWNER, GITHUB_SERVER_URL, GITHUB_RUN_ID).
"""

from __future__ import annotations

import json
import os
import subprocess
from dataclasses import dataclass


@dataclass(frozen=True)
class MonitorIssue:
    label: str
    label_description: str
    title: str
    recovered: str
    """The first line of the comment that closes the issue."""
    what_to_do: str


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def _open_issue(label: str) -> int | None:
    # By label, which only collaborators can set: anyone can open an issue with this title.
    found = json.loads(gh("issue", "list", "--state", "open", "--label", label, "--json", "number"))
    return found[0]["number"] if found else None


def update_issue(issue: MonitorIssue, *, ok: bool, report: str) -> None:
    run = "{}/{}/actions/runs/{}".format(
        os.environ["GITHUB_SERVER_URL"], os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_RUN_ID"],
    )
    body = f"```\n{report}\n```\n\nRun: {run}"
    number = _open_issue(issue.label)
    if ok:
        if number is not None:
            gh("issue", "close", str(number), "--comment", f"{issue.recovered}\n\n{body}")
        return
    if number is not None:
        gh("issue", "comment", str(number), "--body", body)
        return
    gh("label", "create", issue.label, "--force", "--color", "B60205", "--description", issue.label_description)
    gh(
        "issue", "create", "--title", issue.title, "--label", issue.label,
        "--assignee", os.environ["GITHUB_REPOSITORY_OWNER"],
        "--body", f"{body}\n\nWhat to do: {issue.what_to_do}",
    )

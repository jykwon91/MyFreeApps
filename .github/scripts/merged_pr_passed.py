"""Pass only when the commit just pushed to main came from a pull request whose CI passed.

Run by _merged-pr-passed.yml, the one job a deploying CI workflow (ci-<app>.yml, ...) runs on a
push to main. The tests ran on the pull request; repeating them here would test the same change
twice. The deploy still follows this workflow's success, so a direct push, or a merge that went
around `ci-gate`, fails here and is not deployed.

A deploy ships the whole tree, so a commit refused here would go out with the next one that passes.
That one is therefore refused too, unless its pull request's CI started after the refused commit
landed: a pull request is tested merged into main, so that CI ran with the refused change in it.
Three things still get past this:
- CI runs the suites the later pull request affects, which need not include the check that refused
  the earlier one. nightly.yml finds that.
- A commit with `[skip ci]` has no run here to be refused by.
- A Dependabot pull request merged with GITHUB_TOKEN starts no push run at all. It ships with the
  app's next deploy, on its own CI alone until nightly.yml has run.

It does NOT prove that two pull requests merged one after the other work together: main doesn't
require a branch to be up to date, so that is what nightly.yml is for.

Needs: `gh` on PATH, and GITHUB_SHA, GITHUB_REPOSITORY, GITHUB_RUN_ID and GH_TOKEN in the environment.
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from choose_deploy_commit import RETRY_DELAYS_SECONDS, GateError, annotate, run_with_retry

GATE = "ci-gate"
# The GitHub Actions app: any app with checks access can post a check run named `ci-gate`.
ACTIONS_APP_ID = 15368
RECOVERY = (
    "To deploy, merge a pull request opened or pushed to after this commit landed, such as a fix or a revert: its "
    "CI tests this commit too, and its deploy ships both. To deploy a website anyway, start its deploy workflow by "
    "hand on main."
)


class NotPassed(GateError):
    """The commit didn't pass, as opposed to GitHub not answering."""


@dataclass(frozen=True)
class PassedPull:
    number: int
    head: str
    # The Actions run that posted `ci-gate`.
    ci_run_id: int


def _get(path: str) -> Any:
    return json.loads(run_with_retry(["gh", "api", path], f"Could not read {path}. Nothing was deployed; re-run this when GitHub answers."))


def _merged_pull(pulls: list[dict[str, Any]], sha: str) -> dict[str, Any] | None:
    """The pull request whose merge made `sha`: a commit is also listed under pull requests that only contain it."""
    for pull in pulls:
        if pull["merged_at"] and pull["merge_commit_sha"] == sha and pull["base"]["ref"] == "main":
            return pull
    return None


def find_pull(repository: str, sha: str, delays: tuple[int, ...]) -> dict[str, Any]:
    """GitHub links a commit to its pull request a moment after the merge, so an empty answer is asked again."""
    for delay in (*delays, None):
        pull = _merged_pull(_get(f"repos/{repository}/commits/{sha}/pulls"), sha)
        if pull is not None:
            return pull
        if delay is not None:
            annotate("notice", f"No merged pull request listed for {sha} yet; asking again in {delay}s.")
            time.sleep(delay)
    raise NotPassed(f"{sha} was not merged through a pull request, so no CI tested it. Nothing was deployed, and re-running this doesn't change that. {RECOVERY}")


def passed_pull(repository: str, sha: str, delays: tuple[int, ...] = ()) -> PassedPull:
    """The pull request that merged `sha` with a green `ci-gate`; NotPassed when there is none."""
    pull = find_pull(repository, sha, delays)
    number, head = pull["number"], pull["head"]["sha"]
    listed = _get(f"repos/{repository}/commits/{head}/check-runs?check_name={GATE}&per_page=100")["check_runs"]
    gates = [run for run in listed if run["name"] == GATE and run["app"]["id"] == ACTIONS_APP_ID]
    if not gates:
        raise NotPassed(f"#{number} was merged without a {GATE} result on {head}. Nothing was deployed, and re-running this doesn't change that. {RECOVERY}")
    newest = max(gates, key=lambda run: run["id"])
    if newest["conclusion"] != "success":
        if newest["conclusion"] is None:
            raise NotPassed(
                f"#{number} was merged with {GATE} {newest['status']} on {head}. Nothing was deployed. If that CI ends "
                f"green, re-run this. If it doesn't: {RECOVERY}"
            )
        raise NotPassed(
            f"#{number} was merged with {GATE} {newest['conclusion']} on {head}. Nothing was deployed, and re-running "
            f"only this doesn't change that. If that CI failed by chance, re-run it, then this. Otherwise: {RECOVERY}"
        )
    run_id = re.search(r"/actions/runs/(\d+)", newest["details_url"])
    if run_id is None:
        raise GateError(f"Could not tell which run posted {GATE} on {head}: {newest['details_url']}.")
    return PassedPull(number, head, int(run_id[1]))


def undeployed_pushes(repository: str, run_id: int) -> list[dict[str, Any]]:
    """This workflow's earlier runs on main since its last success: a deploy of this commit ships theirs too."""
    workflow_id = _get(f"repos/{repository}/actions/runs/{run_id}")["workflow_id"]
    runs = _get(f"repos/{repository}/actions/workflows/{workflow_id}/runs?branch=main&event=push&per_page=100")["workflow_runs"]
    waiting: list[dict[str, Any]] = []
    for run in sorted((run for run in runs if run["id"] < run_id), key=lambda run: run["id"], reverse=True):
        if run["conclusion"] == "success":
            break
        waiting.append(run)
    return waiting


def check(repository: str, sha: str, run_id: int) -> str:
    pull = passed_pull(repository, sha, RETRY_DELAYS_SECONDS)
    # Judged again rather than by their conclusion: a run can fail for a passing reason, or still be going.
    refused = []
    for run in undeployed_pushes(repository, run_id):
        try:
            passed_pull(repository, run["head_sha"])
        except NotPassed:
            refused.append(run)
    if refused:
        # A re-run keeps its creation time, and tests the same merge into main as the first try.
        tested_at = _get(f"repos/{repository}/actions/runs/{pull.ci_run_id}")["created_at"]
        untested = [run["head_sha"] for run in refused if run["created_at"] >= tested_at]
        if untested:
            raise GateError(
                f"#{pull.number} passed {GATE}, but deploying it would also ship {', '.join(untested)}, which didn't "
                f"pass and landed after that CI started. Nothing was deployed, and re-running this or that CI doesn't "
                f"change that. To deploy, merge a pull request opened or pushed to from now on: its CI tests all of "
                f"it. To deploy a website anyway, start its deploy workflow by hand on main."
            )
    return f"#{pull.number} passed {GATE} on {pull.head}."


def main(env: Mapping[str, str]) -> int:
    try:
        annotate("notice", check(env["GITHUB_REPOSITORY"], env["GITHUB_SHA"], int(env["GITHUB_RUN_ID"])))
    except GateError as exc:
        annotate("error", str(exc))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(os.environ))

"""Choose the ONE commit a production deploy ships.

Run by the first real step of every auto-deploying workflow (deploy-<app>.yml, rendered
from infra/templates/.github/workflows/deploy.yml.j2, and deploy-landing.yml); every later
step uses the `sha` this writes to $GITHUB_OUTPUT.

Under `workflow_run`, github.sha is main's current head, which may not have passed CI yet. So
start from the commit the CI run tested (HEAD_SHA), then move to the newest commit that has
since passed the same CI on main and contains it. Re-running an older commit's CI therefore
deploys the newest passed commit instead of rolling production back past migrations already
applied, whatever order the runs are listed in. A manual run deploys the commit it was
started on, as is.

"Contains" is answered with `git merge-base --is-ancestor` on main's history, not with
GitHub's compare API: that endpoint computes a diff, which GitHub refuses ("this diff is
temporarily unavailable due to heavy server load", HTTP 500) exactly when it is busy, and
only ancestry is needed. The two calls that still reach GitHub (the run listing and the
fetch of main) retry transient failures (5xx, network) with backoff; a 4xx, or a failure
that survives the retries, fails the deploy loudly. The deploy never guesses.

Usage: choose_deploy_commit.py <ci-workflow-file>   (e.g. ci-mybookkeeper.yml)
Needs: a checkout of this repo with full history (fetch-depth: 0), `gh` and `git` on PATH, and
GITHUB_EVENT_NAME, GITHUB_SHA, GITHUB_REPOSITORY, GITHUB_OUTPUT, GH_TOKEN, HEAD_SHA in the
environment.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import time
from collections.abc import Mapping, Sequence

# Seconds to wait before each retry, so a call is tried len(...) + 1 times in all.
RETRY_DELAYS_SECONDS: tuple[int, ...] = (5, 15, 45)

# stderr of gh / git for a failure that is the server or the network, not the request. A plain
# 4xx (bad token, missing workflow, forbidden) never matches: retrying cannot fix it. The
# exceptions are the 4xx GitHub sends to say "slow down": 429 and the secondary rate limit
# (a 403 whose text says so), which clear within the backoff window.
_TRANSIENT = re.compile(
    r"HTTP 5\d\d"
    r"|returned error: 5\d\d"
    r"|error connecting to"
    r"|Could not resolve host"
    r"|no such host"
    r"|dial tcp"
    r"|i/o timeout"
    r"|timed out"
    r"|connection (reset|refused|closed)"
    r"|TLS handshake"
    r"|early EOF"
    r"|unexpected EOF"
    r"|RPC failed"
    r"|hung up unexpectedly"
    r"|Temporary failure"
    r"|Failed to connect to .* port 443"
    r"|Couldn't connect to server"
    r"|SSL_ERROR_SYSCALL"
    r"|SSL_connect"
    r"|HTTP 429"
    r"|secondary rate limit",
    re.IGNORECASE,
)


class GateError(Exception):
    """The deploy must not go ahead; the message becomes the `::error::` annotation."""


def is_transient(stderr: str) -> bool:
    return _TRANSIENT.search(stderr) is not None


def _annotate(level: str, message: str) -> None:
    print(f"::{level}::{' '.join(message.split())}", flush=True)


def run_with_retry(command: Sequence[str], failure: str) -> str:
    """Run `command`, retrying transient failures with backoff. Returns its stdout.

    On a failure that is not transient, or that outlasts the retries, raises GateError
    carrying `failure` plus the command's own error text (it holds the HTTP status).
    """
    attempt = 0
    while True:
        proc = subprocess.run(command, capture_output=True, text=True, check=False)
        if proc.returncode == 0:
            return proc.stdout
        detail = " ".join(proc.stderr.split()) or f"exit status {proc.returncode}"
        if attempt >= len(RETRY_DELAYS_SECONDS) or not is_transient(detail):
            raise GateError(f"{failure} Last error: {detail}")
        delay = RETRY_DELAYS_SECONDS[attempt]
        attempt += 1
        _annotate("warning", f"`{' '.join(command[:3])}` hit a transient error ({detail}); retry {attempt}/{len(RETRY_DELAYS_SECONDS)} in {delay}s.")
        time.sleep(delay)


_MAIN_REF = "refs/remotes/origin/main"


def _has_commit(sha: str) -> bool:
    return subprocess.run(["git", "cat-file", "-e", f"{sha}^{{commit}}"], capture_output=True, check=False).returncode == 0


def _is_ancestor(ancestor: str, descendant: str) -> bool:
    """True when `descendant` contains `ancestor`. Exit 1 means "no"; anything else is an error."""
    proc = subprocess.run(["git", "merge-base", "--is-ancestor", ancestor, descendant], capture_output=True, text=True, check=False)
    if proc.returncode > 1:
        raise GateError(f"Could not compare {ancestor} with {descendant}; not deploying. Last error: {' '.join(proc.stderr.split())}")
    return proc.returncode == 0


def _on_main(sha: str) -> bool:
    """True when `sha` is in main's history. A full-history checkout holds every branch, so a
    commit being present proves nothing: only reachability from main does."""
    return _has_commit(sha) and _is_ancestor(sha, _MAIN_REF)


def choose_commit(ci_workflow: str, repository: str, head_sha: str) -> str:
    """The newest commit that passed `ci_workflow` on main and contains `head_sha`."""
    listing = run_with_retry(
        [
            "gh", "run", "list", "--repo", repository, "--workflow", ci_workflow,
            "--branch", "main", "--event", "push", "--status", "success", "--limit", "20",
            "--json", "headSha", "--jq", ".[].headSha",
        ],
        f"Could not list successful main runs of {ci_workflow}; not deploying.",
    )
    runs = listing.split()
    if not runs:
        raise GateError(f"No successful main run of {ci_workflow} found (expected at least {head_sha}); not deploying.")

    # The job may have waited behind another deploy while newer commits landed on main and
    # passed CI, so fetch main AFTER listing: every listed commit is then in the history.
    run_with_retry(
        ["git", "fetch", "--no-tags", "origin", f"+refs/heads/main:{_MAIN_REF}"],
        "Could not fetch main's history to compare commits; not deploying.",
    )
    if not _on_main(head_sha):
        raise GateError(f"Commit {head_sha} is not in main's history; not deploying.")

    target = head_sha
    for sha in runs:
        if sha == target:
            continue
        if not _on_main(sha):
            # A run for a commit that is not on main (main was rewritten) can't be deployed: the
            # VPS fetches main.
            _annotate("warning", f"Skipping {sha}: not in main's history.")
            continue
        if _is_ancestor(target, sha):
            target = sha
    if target != head_sha:
        _annotate("notice", f"{target} passed CI after {head_sha} and contains it; deploying {target}.")
    return target


def main(argv: Sequence[str], env: Mapping[str, str]) -> int:
    if len(argv) != 2:
        print(f"usage: {argv[0]} <ci-workflow-file>", file=sys.stderr)
        return 2
    try:
        target = env["GITHUB_SHA"]
        if env["GITHUB_EVENT_NAME"] == "workflow_run":
            target = choose_commit(argv[1], env["GITHUB_REPOSITORY"], env["HEAD_SHA"])
    except GateError as exc:
        _annotate("error", str(exc))
        return 1
    with open(env["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        output.write(f"sha={target}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv, os.environ))

"""Wait for a commit's GitHub Actions runs and for the deploys that ship it. See wait-runs.sh.

A deploy is a `workflow_run` run created after CI finishes. Its headSha is main's head at that
moment, not the commit it ships (that is chosen by .github/scripts/choose_deploy_commit.py), so
the listing of runs on a commit neither contains its deploy reliably nor says what a deploy
shipped. This reads the shipped commit from each deploy run's log and accepts the commit itself
or a later one that contains it.

Exit: 0 all succeeded, 1 something didn't, 2 timed out waiting with nothing failed, 64 usage.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import NoReturn, TypedDict

# The deploy gate lives with the workflows; this asks git the same questions it does.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / ".github" / "scripts"))

from choose_deploy_commit import MAIN_REF, GateError, has_commit, is_ancestor  # noqa: E402
from deploy_chains import DeployChain, WorkflowError, deploy_chains, expected_pushes  # noqa: E402

_RUN_FIELDS = "databaseId,workflowName,status,conclusion,headSha,event,createdAt,updatedAt,url"
_PASSED = ("success", "skipped")
# `gh run view --log` lines end "<timestamp>Z   NAME: value" where a step prints its env or inputs.
# Every deploy gives the server DEPLOY_SHA, and an image deploy checks out `ref:` before building.
_CHOSEN = re.compile(r"Z +(?:DEPLOY_SHA|ref): ([0-9a-f]{40})\s*$", re.MULTILINE)
# What choose_deploy_commit.py started from: all a run that failed while choosing has to show.
_TRIGGER = re.compile(r"Z +HEAD_SHA: ([0-9a-f]{40})\s*$", re.MULTILINE)

class Run(TypedDict):
    """One entry of `gh run list --json`, with the fields in _RUN_FIELDS."""

    databaseId: int
    workflowName: str
    status: str
    conclusion: str
    headSha: str
    event: str
    createdAt: str
    updatedAt: str
    url: str


class CommandError(Exception):
    """A `gh` or `git` call failed."""


def _output(*command: str) -> str:
    proc = subprocess.run(command, capture_output=True, text=True, errors="replace", check=False)
    if proc.returncode != 0:
        raise CommandError(f"`{' '.join(command[:3])}` failed: {' '.join(proc.stderr.split())}")
    return proc.stdout


def _list_runs(*selector: str) -> list[Run]:
    listing = _output("gh", "run", "list", *selector, "--limit", "100", "--json", _RUN_FIELDS)
    try:
        return json.loads(listing)
    except ValueError as exc:
        raise CommandError(f"`gh run list` didn't answer with JSON: {listing[:200]}") from exc


def _epoch(timestamp: str) -> float:
    return datetime.strptime(timestamp, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()


def _fetch_main() -> None:
    _output("git", "fetch", "--quiet", "--no-tags", "origin", f"+refs/heads/main:{MAIN_REF}")


def _is_dependabot_update(run: Run) -> bool:
    """GitHub's own dependency update jobs, listed on whatever main's head was when they ran."""
    return run["event"] == "dynamic" and run["workflowName"] == "Dependabot Updates"


@dataclass
class Report:
    done: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    waiting: list[str] = field(default_factory=list)


class Watch:
    def __init__(self, sha: str, workflow: str) -> None:
        self.sha = sha
        self.short = sha[:9]
        self.workflow = workflow
        self.committed = float(_output("git", "show", "-s", "--format=%ct", sha).strip())
        self._logs: dict[tuple[int, str], str] = {}
        self.pushes: list[str] = []
        self.followers: list[DeployChain] = []
        # Only a commit on main has push runs on main, and deploys after them.
        if is_ancestor(sha, MAIN_REF):
            self._read_workflows()

    def _read_workflows(self) -> None:
        """Sets `pushes`, the workflows this commit's own changes start, and `followers`, every deploy."""
        paths = _output("git", "ls-tree", "--name-only", self.sha, ".github/workflows/").split()
        workflows = {path.rsplit("/", 1)[1]: _output("git", "show", f"{self.sha}:{path}") for path in paths if path.endswith(".yml")}
        files = _output("git", "diff", "--name-only", "-z", "--no-renames", f"{self.sha}^1", self.sha).split("\0")
        message = _output("git", "show", "-s", "--format=%B", self.sha)
        self.pushes = expected_pushes(workflows, [name for name in files if name], message)
        self.followers = deploy_chains(workflows)

    def _expected_chains(self, runs: Sequence[Run]) -> list[DeployChain]:
        """The deploys after a workflow that should run for this commit, or that did: GitHub matches
        `paths` against the whole push, which can hold more than this commit changed."""
        started = {run["workflowName"] for run in runs if run["event"] == "push"}
        return [
            chain for chain in self.followers
            if self.workflow in chain.deploy_name and (chain.ci_name in self.pushes or chain.ci_name in started)
        ]

    def _contains_commit(self, other: str) -> bool:
        """True when `other`, a commit on main, is this commit or has it in its history."""
        if not has_commit(other):
            _fetch_main()
        return has_commit(other) and is_ancestor(self.sha, other)

    def _log(self, run: Run) -> str | None:
        key = (run["databaseId"], run["updatedAt"])
        if key not in self._logs:
            try:
                self._logs[key] = _output("gh", "run", "view", str(run["databaseId"]), "--log")
            except CommandError:
                return None
        return self._logs[key]

    def _replacement(self, run: Run) -> Run | None:
        """For a cancelled push run, the run of a later commit that carries its work: one that
        succeeded, else one still going. None when there is neither."""
        if run["conclusion"] != "cancelled" or run["event"] != "push":
            return None
        later = [
            other for other in _list_runs("--workflow", run["workflowName"], "--branch", "main", "--event", "push")
            if other["headSha"] != self.sha
            and (other["status"] != "completed" or other["conclusion"] == "success")
            and self._contains_commit(other["headSha"])
        ]
        return next((other for other in later if other["status"] == "completed"), later[0] if later else None)

    def poll(self) -> Report:
        report = Report()
        # A `workflow_run` run listed on this commit was only created while it was main's head.
        runs = [run for run in _list_runs("--commit", self.sha) if run["event"] != "workflow_run" and not _is_dependabot_update(run)]
        listed = [run for run in runs if self.workflow in run["workflowName"]]
        replaced = {run["databaseId"]: self._replacement(run) for run in runs if run["status"] == "completed"}
        replacements = {run_id: other for run_id, other in replaced.items() if other is not None}
        for run in listed:
            if run["status"] != "completed":
                report.waiting.append(f"{run['workflowName']} is {run['status']} {run['url']}")
            elif run["databaseId"] in replacements:
                other = replacements[run["databaseId"]]
                if other["status"] != "completed":
                    report.waiting.append(f"{run['workflowName']} was cancelled; its replacement is {other['status']} {other['url']}")
                else:
                    report.done.append(f"superseded\t{run['workflowName']}\tby {other['url']}")
            else:
                report.done.append(f"{run['conclusion']}\t{run['workflowName']}")
                if run["conclusion"] not in _PASSED:
                    report.failed.append(f"{run['conclusion']}: {run['workflowName']} {run['url']}")
        chains = self._expected_chains(runs)
        for chain in chains:
            self._poll_chain(chain, runs, replacements, report)
        # A workflow a deploy follows is reported with its deploy.
        accounted = {run["workflowName"] for run in runs if run["event"] == "push"} | {chain.ci_name for chain in chains}
        for name in self.pushes:
            if self.workflow in name and name not in accounted:
                report.waiting.append(f"{name} hasn't started on {self.short}")
        if not listed and not chains:
            report.waiting.append(f"no runs started for {self.sha}")
        return report

    def _poll_chain(self, chain: DeployChain, runs: Sequence[Run], replacements: Mapping[int, Run], report: Report) -> None:
        ci = next((run for run in runs if run["workflowName"] == chain.ci_name and run["event"] == "push"), None)
        if ci is None:
            report.waiting.append(f"{chain.ci_name} hasn't started on {self.short}, so {chain.deploy_name} can't either")
        elif ci["status"] != "completed":
            report.waiting.append(f"{chain.deploy_name} waits for {chain.ci_name} {ci['url']}")
        elif ci["databaseId"] in replacements and replacements[ci["databaseId"]]["status"] != "completed":
            report.waiting.append(f"{chain.deploy_name} waits for the run that replaced {chain.ci_name} {replacements[ci['databaseId']]['url']}")
        elif ci["conclusion"] == "success" or ci["databaseId"] in replacements:
            self._poll_deploy(chain, report)
        elif self.workflow not in chain.ci_name:
            report.failed.append(f"{ci['conclusion']}: {chain.ci_name}, so {chain.deploy_name} won't ship {self.short} {ci['url']}")

    def _poll_deploy(self, chain: DeployChain, report: Report) -> None:
        runs = [
            run for run in _list_runs("--workflow", chain.deploy_file)
            # A run last touched before the commit existed can't have shipped it. Not createdAt: a re-run keeps it.
            if _epoch(run["updatedAt"]) >= self.committed and run["conclusion"] != "skipped"
        ]
        runs.sort(key=lambda run: (_epoch(run["createdAt"]), run["databaseId"]))
        unread: list[str] = []
        for run in (run for run in runs if run["conclusion"] == "success"):
            log = self._log(run)
            shipped = _CHOSEN.search(log or "")
            if shipped is None:
                unread.append(run["url"])
            elif self._contains_commit(shipped.group(1)):
                report.done.append(f"success\t{chain.deploy_name}\tshipped {shipped.group(1)[:9]} {run['url']}")
                return
        running = [run for run in runs if run["status"] != "completed"]
        if running:
            report.waiting.extend(f"{chain.deploy_name} is {run['status']} {run['url']}" for run in running)
            return
        broken: list[str] = []
        for run in (run for run in runs if run["conclusion"] != "success"):
            log = self._log(run) or ""
            target = _CHOSEN.search(log) or _TRIGGER.search(log)
            if target and self._contains_commit(target.group(1)):
                broken.append(f"{run['conclusion']}: {chain.deploy_name} of {target.group(1)[:9]} {run['url']}")
            elif target is None:
                unread.append(run["url"])
        if broken:
            report.failed.extend(broken)
            return
        problem = f"{chain.deploy_name} never appeared: no successful run has shipped {self.short} or a later commit"
        if unread:
            problem += f" (couldn't read which commit these shipped: {' '.join(unread)})"
        report.waiting.append(problem)


def _resolve(ref: str) -> str:
    if ref.isdigit():
        merged = _output("gh", "pr", "view", ref, "--json", "mergeCommit", "--jq", ".mergeCommit.oid").strip()
        if merged in ("", "null"):
            raise CommandError(f"PR #{ref} isn't merged")
        ref = merged
    # Workflow paths below are relative to the repo's root, wherever this was run from.
    os.chdir(_output("git", "rev-parse", "--show-toplevel").strip())
    _fetch_main()
    return _output("git", "rev-parse", "--verify", f"{ref}^{{commit}}").strip()


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        self.print_usage(sys.stderr)
        self.exit(64, f"{message}\n")


def _finish(report: Report) -> int:
    for line in report.done:
        print(line)
    if report.failed:
        print("runs that didn't succeed:")
        for line in report.failed:
            print(f"  {line}")
        return 1
    return 0


def main(argv: Sequence[str]) -> int:
    parser = _Parser(prog="wait-runs.sh", allow_abbrev=False)
    parser.add_argument("ref", help="commit sha or PR number")
    parser.add_argument("--workflow", default="", help="only workflows whose name contains this")
    parser.add_argument("--timeout-min", type=int, default=60)
    options = parser.parse_args(argv)
    interval = float(os.environ.get("WAIT_RUNS_POLL_SECONDS", "30"))
    deadline = time.monotonic() + options.timeout_min * 60
    try:
        watch = Watch(_resolve(options.ref), options.workflow)
    except (CommandError, GateError, WorkflowError) as exc:
        print(exc, file=sys.stderr)
        return 1
    while True:
        try:
            report = watch.poll()
        except (CommandError, GateError) as exc:
            report = Report(waiting=[str(exc)])
        if not report.waiting:
            return _finish(report)
        if time.monotonic() >= deadline:
            status = _finish(report)
            print(f"still waiting on {watch.sha} after {options.timeout_min}m:", file=sys.stderr)
            for line in report.waiting:
                print(f"  {line}", file=sys.stderr)
            # Something that has already failed is the answer, whatever else is still out.
            return status or 2
        time.sleep(interval)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

"""Which runs a commit on main must produce, read from the workflow files at that commit.

A push run is expected when the commit's files match the workflow's `push` trigger. A deploy is expected when its `workflow_run` names a CI workflow whose `push` trigger the commit's
files match. Knowing that up front means a run GitHub hasn't created yet is still waited for.

The system python has no YAML library, so this reads only the block layout these workflows use and
raises on anything else. `scripts/tests/test_deploy_chains.py` checks it against PyYAML.
"""
from __future__ import annotations

import re
import sys
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / ".github" / "scripts"))

from ci_changes import matches_paths  # noqa: E402 - GitHub's `paths:` semantics, already tested there

_SKIP_CI = re.compile(r"\[(skip ci|ci skip|no ci|skip actions|actions skip)\]")
_SKIP_CHECKS = re.compile(r"^skip-checks: ?true\s*$", re.MULTILINE)


class WorkflowError(Exception):
    """A workflow file is laid out in a way this reader doesn't understand."""


@dataclass(frozen=True)
class DeployChain:
    deploy_name: str
    deploy_file: str
    ci_name: str


def _code_lines(text: str) -> list[str]:
    return [line.rstrip() for line in text.splitlines() if line.strip() and not line.lstrip().startswith("#")]


def _indent(line: str) -> int:
    return len(line) - len(line.lstrip())


def _unquote(value: str) -> str:
    return value.strip().strip("\"'")


def _block(lines: Sequence[str], key: str) -> list[str] | None:
    """The lines nested under `key:`, where `lines` is one mapping. None when the key is absent."""
    if not lines:
        return None
    level = _indent(lines[0])
    for position, line in enumerate(lines):
        if _indent(line) != level or not (line.strip() == f"{key}:" or line.strip().startswith(f"{key}: ")):
            continue
        if line.strip() != f"{key}:":
            raise WorkflowError(f"`{key}:` has an inline value: {line.strip()}")
        nested: list[str] = []
        for child in lines[position + 1:]:
            if _indent(child) <= level and not (_indent(child) == level and child.lstrip().startswith("- ")):
                break
            nested.append(child)
        return nested
    return None


def _strings(mapping: Sequence[str], key: str) -> list[str] | None:
    """The list at `key:`, written inline (`[a, b]`) or as `- item` lines. None when the key is absent."""
    for line in mapping:
        if _indent(line) == _indent(mapping[0]) and line.strip().startswith(f"{key}: "):
            value = line.strip()[len(key) + 2:].split(" #")[0].strip()
            if not (value.startswith("[") and value.endswith("]")):
                raise WorkflowError(f"`{key}:` is not a list: {value}")
            return [_unquote(item) for item in value[1:-1].split(",") if item.strip()]
    nested = _block(mapping, key)
    if nested is None:
        return None
    if not all(line.lstrip().startswith("- ") for line in nested):
        raise WorkflowError(f"`{key}:` is not a plain list")
    return [_unquote(line.lstrip()[2:].split(" #")[0]) for line in nested]


def workflow_name(file: str, text: str) -> str:
    """The workflow's `name:`, or its path, which is what GitHub shows for one without."""
    for line in _code_lines(text):
        if line.startswith("name: "):
            return _unquote(line[len("name: "):])
    return f".github/workflows/{file}"


def _trigger(text: str, event: str) -> list[str] | None:
    """The configuration under `on.<event>`: [] when it has none, None when the event doesn't trigger."""
    lines = _code_lines(text)
    for line in lines:
        # `on: push` and `on: [push, pull_request]` name events with no configuration.
        if line.startswith("on: "):
            events = line[len("on: "):].split(" #")[0].strip("[] ").split(",")
            return [] if event in (_unquote(name) for name in events) else None
    return _block(_block(lines, "on") or [], event)


def chained_after(text: str) -> list[str]:
    """Names of the workflows whose completion triggers this one."""
    trigger = _trigger(text, "workflow_run")
    if not trigger:
        return []
    return _strings(trigger, "workflows") or []


def runs_on_push_to_main(text: str, files: Sequence[str]) -> bool:
    push = _trigger(text, "push")
    if push is None:
        return False
    if not push:
        return True
    for unsupported in ("paths-ignore", "branches-ignore"):
        if any(line.strip().startswith(f"{unsupported}:") for line in push):
            raise WorkflowError(f"`push.{unsupported}` is not supported")
    branches = _strings(push, "branches")
    if branches is None:
        if any(line.strip().startswith("tags") for line in push):
            raise WorkflowError("`push.tags` without `push.branches` is not supported")
    elif any(character in branch for branch in branches for character in "*?[+!"):
        raise WorkflowError(f"branch patterns are not supported: {branches}")
    elif "main" not in branches:
        return False
    paths = _strings(push, "paths")
    return paths is None or matches_paths(files, paths)


def _skips_ci(message: str) -> bool:
    """GitHub's two ways of pushing without runs: a marker anywhere, or a closing `skip-checks` trailer."""
    closing = message.strip().split("\n\n")[-1]
    return bool(_SKIP_CI.search(message) or _SKIP_CHECKS.search(closing))


def deploy_chains(workflows: Mapping[str, str]) -> list[DeployChain]:
    """Every deploy and the workflow it runs after. `workflows` maps file name to text."""
    deploys = {file: text for file, text in workflows.items() if file.startswith("deploy-")}
    if not deploys:
        raise WorkflowError("found no deploy-*.yml workflow to judge")
    names = {workflow_name(file, text) for file, text in workflows.items()}
    chains: list[DeployChain] = []
    for deploy_file, text in sorted(deploys.items()):
        for ci_name in chained_after(text):
            if ci_name not in names:
                raise WorkflowError(f"{deploy_file} runs after `{ci_name}`, which no workflow is named")
            chains.append(DeployChain(workflow_name(deploy_file, text), deploy_file, ci_name))
    return chains


def expected_pushes(workflows: Mapping[str, str], files: Sequence[str], message: str) -> list[str]:
    """Names of the workflows a push to main of `files` with commit `message` starts."""
    if _skips_ci(message):
        return []
    return [workflow_name(file, text) for file, text in sorted(workflows.items()) if runs_on_push_to_main(text, files)]


def expected_deploys(workflows: Mapping[str, str], files: Sequence[str], message: str) -> list[DeployChain]:
    """The deploys a push of `files` with commit `message` sets off."""
    pushes = expected_pushes(workflows, files, message)
    return [chain for chain in deploy_chains(workflows) if chain.ci_name in pushes]

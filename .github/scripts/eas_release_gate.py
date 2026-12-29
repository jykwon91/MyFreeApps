"""Gates for a phone app's release workflows: mobile-update-<app>.yml and mobile-release-<app>.yml.

Both are rendered from infra/templates/.github/workflows/mobile-{update,release}.yml.j2 for an app
with `mobile_release: true` in its app.yaml.

An over-the-air update (`eas update`) replaces only the JavaScript bundle. It is safe only on a
binary built from the same native code, which the app's `runtimeVersion` (policy `fingerprint`)
names: an update is served only to binaries with an identical runtime version. So an update whose
fingerprint no store binary has would reach nobody, and the change it carries needs a new binary.
`ota` compares the commit's fingerprint, per platform, with the newest finished store build on the
`production` channel, and refuses (exit 1, `::error::`) unless every platform that has a build
matches. Nothing is published on a refusal.

Subcommands (run from the repository root; `<project>` is the app's mobile directory):

    eas_release_gate.py token
        Fail unless EXPO_TOKEN is set. A missing secret is a setup step, never a skip.
    eas_release_gate.py ota <project>
        Writes `platform=<ios|android|all>` to $GITHUB_OUTPUT for `eas update --platform`.
    eas_release_gate.py release <project>
        Before a store build: EXPO_TOKEN set, and eas.json's production submit profile names the
        App Store Connect app (`ascAppId`), which a non-interactive iOS submit needs.
    eas_release_gate.py summary <project> <build-json>
        Write the build links from `eas build --json` and the next step to $GITHUB_STEP_SUMMARY.

Needs EAS_CLI_VERSION and RELEASE_WORKFLOW (the release workflow's name) in the environment for
`ota`, and `npx` with the project's dependencies installed (`npm ci`).
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

CHANNEL = "production"
PLATFORMS: tuple[str, ...] = ("ios", "android")
_SUBMIT_PROFILE = "production"


class GateError(Exception):
    """The workflow must stop; the message becomes the `::error::` annotation."""


@dataclass(frozen=True)
class Completed:
    returncode: int
    stdout: str
    stderr: str


Runner = Callable[[Sequence[str], Path], Completed]


def run_command(command: Sequence[str], cwd: Path) -> Completed:
    proc = subprocess.run(list(command), cwd=cwd, capture_output=True, text=True, check=False)
    return Completed(proc.returncode, proc.stdout, proc.stderr)


def _annotate(level: str, message: str) -> None:
    print(f"::{level}::{' '.join(message.split())}", flush=True)


def require_token(env: Mapping[str, str]) -> None:
    if not env.get("EXPO_TOKEN", "").strip():
        raise GateError(
            "The EXPO_TOKEN secret is not set, so nothing can be published or built. Create an access "
            "token at expo.dev (account jykwon91, Settings > Access tokens) and add it to this repository "
            "as the Actions secret EXPO_TOKEN, then re-run this workflow."
        )


@dataclass(frozen=True)
class OtaDecision:
    """The `eas update --platform` value, and the platforms it reaches."""

    platform: str
    platforms: tuple[str, ...]


def decide_ota(local: Mapping[str, str], built: Mapping[str, str | None], release_workflow: str) -> OtaDecision:
    """Which platforms an update may go to. `local` is this commit's runtime version per platform;
    `built` the newest finished store build's on the channel (None: that platform has no build).

    Refuses when any built platform's runtime differs (a new binary is needed: publishing would
    leave that platform's users without the change, while the other platform got it), and when no
    platform has a build at all (the update would reach nobody).
    """
    mismatched = [
        f"{platform} (store build {built[platform] or 'has no runtime version'}, this commit {local[platform]})"
        for platform in PLATFORMS
        if platform in built and built[platform] != local[platform]
    ]
    if mismatched:
        raise GateError(
            "This commit changes native code (its runtime fingerprint differs from the newest store build on "
            f"channel '{CHANNEL}': {'; '.join(mismatched)}), so an over-the-air update cannot carry it and none "
            f"was published. A new binary is required: run the '{release_workflow}' workflow (Actions > "
            f"{release_workflow} > Run workflow). Later JS-only commits update over the air again once that "
            "build is on the store."
        )
    matching = tuple(platform for platform in PLATFORMS if platform in built)
    if not matching:
        raise GateError(
            f"No finished store build on channel '{CHANNEL}' exists yet, so an update would reach nobody and none "
            f"was published. Run the '{release_workflow}' workflow first."
        )
    return OtaDecision("all" if matching == PLATFORMS else matching[0], matching)


def _json_from(result: Completed, what: str) -> Any:
    if result.returncode != 0:
        detail = " ".join(result.stderr.split()) or f"exit status {result.returncode}"
        raise GateError(f"Could not {what}; nothing was published. Last error: {detail}")
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise GateError(f"Could not {what}: the output was not JSON ({exc}); nothing was published.") from exc


def local_runtime(project: Path, platform: str, run: Runner) -> str:
    """The runtime version `eas update` will publish this commit under (expo-updates computes it)."""
    data = _json_from(
        run(["npx", "expo-updates", "runtimeversion:resolve", "--platform", platform], project),
        f"resolve this commit's {platform} runtime version",
    )
    runtime = data.get("runtimeVersion") if isinstance(data, dict) else None
    if not isinstance(runtime, str) or not runtime:
        raise GateError(f"expo-updates gave no {platform} runtime version; check runtimeVersion in app.json.")
    return runtime


def latest_store_runtime(project: Path, platform: str, eas_cli: str, run: Runner) -> str | None:
    """The newest finished store build's runtime version on the channel: None when the platform has
    no such build, "" when that build has no runtime version (built before expo-updates)."""
    builds = _json_from(
        run(
            [
                "npx", "--yes", eas_cli, "build:list", "--platform", platform, "--channel", CHANNEL,
                "--distribution", "store", "--status", "finished", "--limit", "1", "--json", "--non-interactive",
            ],
            project,
        ),
        f"list the {platform} store builds on channel '{CHANNEL}'",
    )
    if not isinstance(builds, list):
        raise GateError(f"eas build:list returned {type(builds).__name__}, not a list; nothing was published.")
    if not builds:
        return None
    # eas-cli prints its GraphQL BuildFragment: the runtime version is `runtime.version`.
    runtime = (builds[0].get("runtime") or {}).get("version")
    return runtime if isinstance(runtime, str) else ""


def ota(project: Path, env: Mapping[str, str], run: Runner) -> OtaDecision:
    require_token(env)
    eas_cli = f"eas-cli@{env['EAS_CLI_VERSION']}"
    local = {platform: local_runtime(project, platform, run) for platform in PLATFORMS}
    built: dict[str, str | None] = {}
    for platform in PLATFORMS:
        runtime = latest_store_runtime(project, platform, eas_cli, run)
        if runtime is not None:
            built[platform] = runtime
    return decide_ota(local, built, env["RELEASE_WORKFLOW"])


def release_preflight(project: Path, env: Mapping[str, str]) -> None:
    require_token(env)
    eas = json.loads((project / "eas.json").read_text(encoding="utf-8"))
    ios = (eas.get("submit", {}).get(_SUBMIT_PROFILE) or {}).get("ios") or {}
    app_id = ios.get("ascAppId")
    if not (isinstance(app_id, str) and app_id.isdigit()):
        raise GateError(
            f"{project}/eas.json has no submit.{_SUBMIT_PROFILE}.ios.ascAppId, which a non-interactive App Store "
            "submit needs. It is the app's Apple ID (App Store Connect > the app > App Information > Apple ID, "
            "digits only): add it there in a pull request, then re-run. No build was started."
        )


def build_links(project: Path, builds: Any) -> list[str]:
    config = json.loads((project / "app.json").read_text(encoding="utf-8"))["expo"]
    base = f"https://expo.dev/accounts/{config['owner']}/projects/{config['slug']}/builds"
    if not isinstance(builds, list):
        builds = [builds]
    return [f"{build.get('platform', '?')}: {base}/{build['id']}" for build in builds if isinstance(build, dict) and build.get("id")]


def summary(project: Path, build_json: Path, env: Mapping[str, str]) -> str:
    try:
        links = build_links(project, json.loads(build_json.read_text(encoding="utf-8")))
    except (OSError, json.JSONDecodeError, KeyError) as exc:
        links = []
        _annotate("warning", f"Could not read the build list from {build_json} ({exc}); find the build at expo.dev.")
    lines = [
        "## Store build finished",
        "",
        *[f"- {link}" for link in links],
        "",
        "EAS submits it to App Store Connect. Apple processes it (often 10-30 minutes); it then shows in "
        "TestFlight (App Store Connect > the app > TestFlight), where testers get it. For the App Store, add it "
        "to a version there and submit that for review.",
    ]
    text = "\n".join(lines) + "\n"
    _append_summary(env, text)
    print(text)
    return text


def _append_summary(env: Mapping[str, str], text: str) -> None:
    path = env.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as out:
            out.write(text)


def _write_output(env: Mapping[str, str], key: str, value: str) -> None:
    with open(env["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
        out.write(f"{key}={value}\n")


_USAGE = "usage: eas_release_gate.py token | ota <project> | release <project> | summary <project> <build-json>"


def main(argv: Sequence[str], env: Mapping[str, str], run: Runner = run_command) -> int:
    args = list(argv[1:])
    command = args[0] if args else ""
    arity = {"token": 1, "ota": 2, "release": 2, "summary": 3}
    if arity.get(command) != len(args):
        print(_USAGE, file=sys.stderr)
        return 2
    try:
        if command == "token":
            require_token(env)
        elif command == "ota":
            decision = ota(Path(args[1]), env, run)
            _write_output(env, "platform", decision.platform)
            _annotate("notice", f"Runtime fingerprints match the store builds for {', '.join(decision.platforms)}; publishing.")
        elif command == "release":
            release_preflight(Path(args[1]), env)
        else:
            summary(Path(args[1]), Path(args[2]), env)
    except GateError as exc:
        _annotate("error", str(exc))
        _append_summary(env, f"## Stopped\n\n{exc}\n")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv, os.environ))

"""Gates for a phone app's release workflows: mobile-update-<app>.yml and mobile-release-<app>.yml.

Both are rendered from infra/templates/.github/workflows/mobile-{update,release}.yml.j2 for an app
with `mobile_release: true` in its app.yaml.

An over-the-air update (`eas update`) replaces only the JavaScript bundle. It is safe only on a
binary built from the same native code, which the app's `runtimeVersion` (policy `fingerprint`)
names: an update is served only to binaries with an identical runtime version. So an update whose
fingerprint no store binary has would reach nobody, and the change it carries needs a new binary.
`ota` compares the commit's fingerprint, per platform, with the newest finished store build on the
`production` channel, and refuses (exit 1, `::error::`) unless every platform that has a build
matches. Nothing is published on a refusal. `published` then checks that `eas update` published
under the runtime versions `ota` compared, so a disagreement between the two never passes as success.

Subcommands (run from the repository root; `<project>` is the app's mobile directory):

    eas_release_gate.py token
        Fail unless EXPO_TOKEN is set. A missing secret is a setup step, never a skip.
    eas_release_gate.py ota <project>
        Writes `platform=<ios|android|all>` (for `eas update --platform`) and `runtimes=<json>`
        (the runtime version per platform published to) to $GITHUB_OUTPUT.
    eas_release_gate.py published <update-json>
        Fail unless `eas update --json` output holds one update per platform in $EXPECTED_RUNTIMES
        (the `runtimes` output), each under that runtime version.
    eas_release_gate.py release <project>
        Before a store build: EXPO_TOKEN set, and eas.json's production submit profile names the
        App Store Connect app (`ascAppId`), which a non-interactive iOS submit needs.
    eas_release_gate.py summary <project> <build-json>
        Write the build links from `eas build --json` and the next step to $GITHUB_STEP_SUMMARY.

Environment: EAS_BIN (the locked eas-cli from infra/eas-cli), RELEASE_WORKFLOW (the release
workflow's name) and TOKEN_ENVIRONMENT (the GitHub environment holding EXPO_TOKEN). `ota` runs
expo-updates from the project's installed dependencies (`npm ci`), never a download.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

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
        environment = env.get("TOKEN_ENVIRONMENT") or "the job's"
        raise GateError(
            "The EXPO_TOKEN secret is not set, so nothing can be published or built. Create an access "
            "token at expo.dev (account jykwon91, Settings > Access tokens) and add it as the secret EXPO_TOKEN "
            f"of the GitHub environment '{environment}' (Settings > Environments; deployment branches: main "
            "only), then re-run this workflow."
        )


@dataclass(frozen=True)
class OtaDecision:
    """The `eas update --platform` value, and the runtime version each published platform gets."""

    platform: str
    runtimes: dict[str, str]


def decide_ota(local: Mapping[str, str], built: Mapping[str, str | None], release_workflow: str) -> OtaDecision:
    """Which platforms an update may go to. `local` is this commit's runtime version per platform;
    `built` the newest finished store build's on the channel (a platform with no build is absent).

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
            f"{release_workflow} > Run workflow). It runs this update again when its build is submitted."
        )
    matching = tuple(platform for platform in PLATFORMS if platform in built)
    if not matching:
        raise GateError(
            f"No finished store build on channel '{CHANNEL}' exists yet, so an update would reach nobody and none "
            f"was published. Run the '{release_workflow}' workflow first."
        )
    return OtaDecision("all" if matching == PLATFORMS else matching[0], {p: local[p] for p in matching})


def _json_from(result: Completed, what: str) -> object:
    if result.returncode != 0:
        detail = " ".join(result.stderr.split()) or f"exit status {result.returncode}"
        raise GateError(f"Could not {what}. Last error: {detail}")
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise GateError(f"Could not {what}: the output was not JSON ({exc}).") from exc


def local_runtime(project: Path, platform: str, run: Runner) -> str:
    """The runtime version `eas update` will publish this commit under (expo-updates computes it)."""
    data = _json_from(
        run(["npx", "--no", "expo-updates", "runtimeversion:resolve", "--platform", platform], project),
        f"resolve this commit's {platform} runtime version; nothing was published",
    )
    runtime = data.get("runtimeVersion") if isinstance(data, dict) else None
    if not isinstance(runtime, str) or not runtime:
        raise GateError(f"expo-updates gave no {platform} runtime version; check runtimeVersion in app.json.")
    return runtime


def latest_store_runtime(project: Path, platform: str, eas_bin: str, run: Runner) -> str | None:
    """The newest finished store build's runtime version on the channel: None when the platform has
    no such build, "" when that build has no runtime version (built before expo-updates)."""
    builds = _json_from(
        run(
            [
                eas_bin, "build:list", "--platform", platform, "--channel", CHANNEL,
                "--distribution", "store", "--status", "finished", "--limit", "1", "--json", "--non-interactive",
            ],
            project,
        ),
        f"list the {platform} store builds on channel '{CHANNEL}'; nothing was published",
    )
    if not isinstance(builds, list):
        raise GateError(f"eas build:list returned {type(builds).__name__}, not a list; nothing was published.")
    if not builds:
        return None
    # eas-cli prints its GraphQL BuildFragment: the runtime version is `runtime.version`.
    first = builds[0] if isinstance(builds[0], dict) else {}
    runtime = (first.get("runtime") or {}).get("version")
    return runtime if isinstance(runtime, str) else ""


def ota(project: Path, env: Mapping[str, str], run: Runner) -> OtaDecision:
    require_token(env)
    local = {platform: local_runtime(project, platform, run) for platform in PLATFORMS}
    built: dict[str, str | None] = {}
    for platform in PLATFORMS:
        runtime = latest_store_runtime(project, platform, env["EAS_BIN"], run)
        if runtime is not None:
            built[platform] = runtime
    return decide_ota(local, built, env["RELEASE_WORKFLOW"])


def check_published(updates: object, expected: Mapping[str, str]) -> None:
    """`updates` is `eas update --json` output: one entry per platform with `platform` and
    `runtimeVersion`. Each expected platform must appear, under its runtime version, and no other."""
    if not isinstance(updates, list) or not updates:
        raise GateError("eas update printed no updates; check the run log and the EAS dashboard.")
    published: dict[str, str] = {}
    for update in updates:
        if not isinstance(update, dict):
            raise GateError(f"eas update printed {update!r}, not an update.")
        published[str(update.get("platform", "")).lower()] = str(update.get("runtimeVersion", ""))
    if published != dict(expected):
        raise GateError(
            f"eas update published under runtime versions {published}, but the gate compared {dict(expected)} with "
            "the store builds. The update reaches no binary it was checked against. Roll it back "
            "(`eas update:rollback`, see apps/<app>/CLAUDE.md) and find why the two computations differ."
        )


def release_preflight(project: Path, env: Mapping[str, str]) -> None:
    require_token(env)
    eas = json.loads((project / "eas.json").read_text(encoding="utf-8"))
    ios = (eas.get("submit", {}).get(_SUBMIT_PROFILE) or {}).get("ios") or {}
    app_id = ios.get("ascAppId")
    if not (isinstance(app_id, str) and app_id.isdigit()):
        raise GateError(
            f"{project}/eas.json has no submit.{_SUBMIT_PROFILE}.ios.ascAppId, which a non-interactive App Store "
            "submit needs. It is the app's Apple ID (App Store Connect > the app > App Information > Apple ID, "
            "digits only): add it there in a pull request, then re-run. No build was started. The run also "
            "needs the signing credentials and an App Store Connect API key stored in EAS (`eas credentials "
            "--platform ios`, once, interactively); it never creates them."
        )


def build_links(project: Path, builds: object) -> list[str]:
    config = json.loads((project / "app.json").read_text(encoding="utf-8"))["expo"]
    base = f"https://expo.dev/accounts/{config['owner']}/projects/{config['slug']}/builds"
    entries = builds if isinstance(builds, list) else [builds]
    return [
        f"{build.get('platform', '?')}: {base}/{build['id']}"
        for build in entries
        if isinstance(build, dict) and build.get("id")
    ]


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
        "EAS submitted it to App Store Connect. Apple processes it (often 10-30 minutes); it then shows in "
        "TestFlight (App Store Connect > the app > TestFlight), where testers get it. For the App Store, add it "
        "to a version there and submit that for review. This run also started the over-the-air update "
        "workflow, so JS commits made since this build reach it.",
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


def _read_json(path: Path, what: str) -> object:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise GateError(f"Could not read {what} from {path}: {exc}") from exc


_USAGE = (
    "usage: eas_release_gate.py token | ota <project> | published <update-json> | release <project> | "
    "summary <project> <build-json>"
)
_ARITY = {"token": 1, "ota": 2, "published": 2, "release": 2, "summary": 3}


def main(argv: Sequence[str], env: Mapping[str, str], run: Runner = run_command) -> int:
    args = list(argv[1:])
    command = args[0] if args else ""
    if _ARITY.get(command) != len(args):
        print(_USAGE, file=sys.stderr)
        return 2
    try:
        if command == "token":
            require_token(env)
        elif command == "ota":
            decision = ota(Path(args[1]), env, run)
            _write_output(env, "platform", decision.platform)
            _write_output(env, "runtimes", json.dumps(decision.runtimes, sort_keys=True, separators=(",", ":")))
            _annotate("notice", f"Runtime fingerprints match the store builds for {', '.join(decision.runtimes)}; publishing.")
        elif command == "published":
            expected = json.loads(env.get("EXPECTED_RUNTIMES") or "{}")
            if not isinstance(expected, dict) or not expected:
                raise GateError("EXPECTED_RUNTIMES is empty; the gate's `runtimes` output did not reach this step.")
            check_published(_read_json(Path(args[1]), "the eas update output"), expected)
            _annotate("notice", f"Published under the gated runtime versions: {expected}.")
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

"""Conformance: the phone apps' over-the-air update and store release workflows."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pytest
import yaml

from tests.conformance_support import _RELEASE_APPS, _WORKFLOW_FILES, _read


class TestMobileReleaseConfigured:
    """An app with `mobile_release: true` ships its JS over the air. That is safe only when the
    binary checks EAS Update on its channel and the runtime version is the native fingerprint, so
    an update never reaches a binary with other native code, and launch never waits on the network."""

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_app_json_configures_updates(self, app: str) -> None:
        expo = json.loads(_read("apps", app, "mobile", "app.json"))["expo"]
        assert expo["runtimeVersion"] == {"policy": "fingerprint"}
        assert expo["updates"]["url"] == f"https://u.expo.dev/{expo['extra']['eas']['projectId']}"
        assert expo["updates"]["checkAutomatically"] == "ON_LOAD"
        # 0: start at once from the cached or embedded bundle; a new update applies next launch.
        assert expo["updates"]["fallbackToCacheTimeout"] == 0
        assert expo["updates"].get("enabled", True) is True

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_expo_updates_is_a_dependency(self, app: str) -> None:
        manifest = json.loads(_read("apps", app, "mobile", "package.json"))
        assert "expo-updates" in manifest["dependencies"]

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_build_profiles_set_their_channels(self, app: str) -> None:
        profiles = json.loads(_read("apps", app, "mobile", "eas.json"))["build"]
        assert profiles["production"]["channel"] == "production"
        assert profiles["testflight"]["channel"] == "production"
        assert profiles["development"]["channel"] == "development"
        # Internal APKs get their own channel: a production update never reaches a test install.
        assert profiles["apk"]["channel"] == "preview"

    def test_only_listed_apps_ship_over_the_air(self) -> None:
        assert _RELEASE_APPS == ["myfoodlog", "myquicklist"]


# The update job: a manual run from main, or a SUCCESSFUL mobile CI run for a push to main. Dropping
# any part would let a failed or PR run publish JS nobody tested.
_UPDATE_IF = (
    "(github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') || "
    "(github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && "
    "github.event.workflow_run.head_branch == 'main')"
)


def _updates_on_its_own(app: str) -> bool:
    """False when app.yaml sets `automated_mobile_update: false` (no first store build yet)."""
    return yaml.safe_load(_read("apps", app, "app.yaml")).get("automated_mobile_update", True)


_UNLOCKED_INSTALL = re.compile(r"npx\s+(--yes|-y)\b|npx\s+eas-cli|npm\s+(install|i)\s+(-g|--global)|eas-cli@")


class TestReleaseWorkflows:
    """The rendered OTA and store-release workflows keep their safety steps."""

    @staticmethod
    def _job(name: str, job_id: str = "") -> dict[str, Any]:
        jobs = yaml.safe_load(_read(".github", "workflows", name))["jobs"]
        return jobs[job_id or next(iter(jobs))]

    @classmethod
    def _runs(cls, name: str, job_id: str = "") -> list[str]:
        return [step.get("run", "") for step in cls._job(name, job_id)["steps"]]

    @staticmethod
    def _index(runs: list[str], needle: str) -> int:
        (index,) = [i for i, run in enumerate(runs) if needle in run]
        return index

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_the_update_runs_only_for_main_after_ci_passed(self, app: str) -> None:
        job = self._job(f"mobile-update-{app}.yml")
        assert job["if"] == _UPDATE_IF
        assert job["permissions"] == {"contents": "read", "actions": "read"}
        assert job["environment"] == "mobile-update"
        assert job["concurrency"] == {"group": f"mobile-update-{app}", "cancel-in-progress": False}

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_the_release_runs_only_from_main(self, app: str) -> None:
        workflow = yaml.safe_load(_read(".github", "workflows", f"mobile-release-{app}.yml"))
        assert set(workflow["jobs"]) == {"release", "start-update"}
        job = workflow["jobs"]["release"]
        assert job["if"] == "github.ref == 'refs/heads/main'"
        assert job["permissions"] == {"contents": "read", "actions": "read"}
        assert job["environment"] == "mobile-release"
        assert job["concurrency"] == {"group": f"mobile-release-{app}", "cancel-in-progress": False}

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_the_follow_up_update_is_its_own_job(self, app: str) -> None:
        """A failed dispatch re-runs alone, never repeating the store build and submit."""
        job = self._job(f"mobile-release-{app}.yml", "start-update")
        assert job["needs"] == "release"
        assert job["permissions"] == {"actions": "write"}
        assert "environment" not in job and "if" not in job
        assert self._runs(f"mobile-release-{app}.yml", "start-update") == [
            f'gh workflow run mobile-update-{app}.yml --repo "$GITHUB_REPOSITORY" --ref main'
        ]

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_the_fingerprint_gate_runs_before_the_publish_and_checks_it_after(self, app: str) -> None:
        name = f"mobile-update-{app}.yml"
        steps, runs = self._job(name)["steps"], self._runs(name)
        gate = self._index(runs, f"eas_release_gate.py ota apps/{app}/mobile")
        publish = self._index(runs, '"$EAS_BIN" update ')
        published = self._index(runs, "eas_release_gate.py published")
        assert gate < publish < published
        assert steps[gate]["id"] == "runtime"
        assert not any(step.get("continue-on-error") for step in steps)
        assert steps[publish]["env"]["PLATFORM"] == "${{ steps.runtime.outputs.platform }}"
        assert steps[published]["env"]["EXPECTED_RUNTIMES"] == "${{ steps.runtime.outputs.runtimes }}"
        assert "--channel production" in runs[publish] and "--json" in runs[publish]

    @pytest.mark.parametrize("app", [app for app in _RELEASE_APPS if _updates_on_its_own(app)])
    def test_the_update_follows_mobile_ci_on_main(self, app: str) -> None:
        workflow = yaml.safe_load(_read(".github", "workflows", f"mobile-update-{app}.yml"))
        ci_name = yaml.safe_load(_read(".github", "workflows", f"ci-mobile-{app}.yml"))["name"]
        assert workflow[True]["workflow_run"] == {"workflows": [ci_name], "types": ["completed"], "branches": ["main"]}

    @pytest.mark.parametrize("app", [app for app in _RELEASE_APPS if not _updates_on_its_own(app)])
    def test_an_app_set_to_manual_updates_has_no_automatic_trigger(self, app: str) -> None:
        """`automated_mobile_update: false`: until the first store build exists, only a manual run (or the release's follow-up)."""
        workflow = yaml.safe_load(_read(".github", "workflows", f"mobile-update-{app}.yml"))
        assert set(workflow[True]) == {"workflow_dispatch"}

    @pytest.mark.parametrize("workflow", ["mobile-update", "mobile-release"])
    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_a_manual_run_ships_only_a_commit_that_passed_mobile_ci(self, app: str, workflow: str) -> None:
        runs = self._runs(f"{workflow}-{app}.yml")
        choose = self._index(runs, "choose_deploy_commit.py")
        assert runs[choose] == f"python3 .github/scripts/choose_deploy_commit.py ci-mobile-{app}.yml --manual-newest-passed"
        steps = self._job(f"{workflow}-{app}.yml")["steps"]
        checkouts = [i for i, step in enumerate(steps) if str(step.get("uses", "")).startswith("actions/checkout@")]
        assert steps[checkouts[-1]]["with"]["ref"] == "${{ steps.gate.outputs.sha }}" and choose < checkouts[-1]

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_the_release_checks_its_setup_then_builds(self, app: str) -> None:
        workflow = yaml.safe_load(_read(".github", "workflows", f"mobile-release-{app}.yml"))
        assert set(workflow[True]) == {"workflow_dispatch"}
        runs = self._runs(f"mobile-release-{app}.yml", "release")
        preflight = self._index(runs, "eas_release_gate.py release")
        build = self._index(runs, '"$EAS_BIN" build ')
        assert preflight < build
        assert not any("gh workflow run" in run for run in runs)
        assert "--auto-submit" in runs[build] and "--freeze-credentials" in runs[build]

    @pytest.mark.parametrize("workflow", ["mobile-update", "mobile-release"])
    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_eas_cli_is_the_locked_install(self, app: str, workflow: str) -> None:
        text = _read(".github", "workflows", f"{workflow}-{app}.yml")
        assert not _UNLOCKED_INSTALL.search(text), "run eas-cli from infra/eas-cli's lockfile, never a download"
        workflow_env = yaml.safe_load(text)["env"]
        assert workflow_env["EAS_BIN"] == "${{ github.workspace }}/infra/eas-cli/node_modules/.bin/eas"
        assert "npm ci --prefix infra/eas-cli --ignore-scripts --no-audit --no-fund" in self._runs(f"{workflow}-{app}.yml")

    def test_ci_installs_and_runs_the_locked_eas_cli(self) -> None:
        """Dependabot bumps infra/eas-cli; the release workflows only run on main, so CI runs it."""
        job = yaml.safe_load(_read(".github", "workflows", "ci-mobile.yml"))["jobs"]["eas-cli"]
        runs = [step.get("run", "") for step in job["steps"]]
        assert runs[-2:] == [
            "npm ci --prefix infra/eas-cli --ignore-scripts --no-audit --no-fund",
            "infra/eas-cli/node_modules/.bin/eas --version",
        ]
        assert not any(step.get("continue-on-error") for step in job["steps"])

    def test_the_lockfile_node_matches_every_job_that_installs_it(self) -> None:
        """npm resolves overrides differently across versions: the lockfile is written with Node 22's
        npm (infra/eas-cli/README.md), so every job that runs `npm ci` on it uses Node 22."""
        assert "Node 22" in _read("infra", "eas-cli", "README.md")
        workflows = ["ci-mobile.yml", *[f"{w}-{app}.yml" for app in _RELEASE_APPS for w in ("mobile-update", "mobile-release")]]
        for name in workflows:
            for job_id, job in yaml.safe_load(_read(".github", "workflows", name))["jobs"].items():
                steps = job.get("steps") or []
                if not any("--prefix infra/eas-cli" in step.get("run", "") for step in steps):
                    continue
                nodes = [s["with"]["node-version"] for s in steps if str(s.get("uses", "")).startswith("actions/setup-node@")]
                assert nodes == ["22"], f"{name}:{job_id} installs infra/eas-cli on Node {nodes}"

    # Patched floors for advisories in eas-cli's own tree (tar, node-forge, ws, ...), forced with npm
    # `overrides`: eas-cli 28.5.0 pins the vulnerable versions. A relock that drops one fails here.
    _EAS_CLI_PATCHED = {
        "glob": (14, 0, 6), "node-forge": (1, 5, 0), "semver": (7, 8, 6), "tar": (8, 0, 0),
        "ts-deepmerge": (8, 0, 0), "uuid": (11, 1, 1), "ws": (8, 23, 0),
    }

    def test_the_locked_eas_cli_keeps_its_security_overrides(self) -> None:
        overrides = json.loads(_read("infra", "eas-cli", "package.json"))["overrides"]
        assert {key.split("@")[0] for key in overrides} == set(self._EAS_CLI_PATCHED)
        packages = json.loads(_read("infra", "eas-cli", "package-lock.json"))["packages"]
        for name, floor in self._EAS_CLI_PATCHED.items():
            entry = packages[f"node_modules/{name}"]
            version = tuple(int(part) for part in entry["version"].split("-")[0].split("."))
            assert version >= floor, f"infra/eas-cli locks {name} {entry['version']}, below the patched {floor}"

    def test_the_locked_eas_cli_stays_out_of_the_root_workspaces(self) -> None:
        manifest = json.loads(_read("infra", "eas-cli", "package.json"))
        version = manifest["dependencies"]["eas-cli"]
        assert re.fullmatch(r"\d+\.\d+\.\d+", version), "pin eas-cli to an exact version"
        lock = json.loads(_read("infra", "eas-cli", "package-lock.json"))
        assert lock["packages"]["node_modules/eas-cli"]["version"] == version
        workspaces = json.loads(_read("package.json"))["workspaces"]
        assert not any(w.startswith("infra/eas-cli") for w in workspaces)
        assert "node_modules/eas-cli" not in json.loads(_read("package-lock.json"))["packages"]

    @pytest.mark.parametrize(
        "path", [p for p in _WORKFLOW_FILES if "EXPO_TOKEN" in p.read_text(encoding="utf-8")], ids=lambda p: p.name
    )
    def test_expo_token_comes_only_from_secrets(self, path: Path) -> None:
        """Bound only as an env var from the secret; never a literal, an input, or shell text that could print it."""
        text = path.read_text(encoding="utf-8")
        allowed = {"${{ secrets.EXPO_TOKEN }}", "${{ '{{' }} secrets.EXPO_TOKEN {{ '}}' }}"}
        bindings = re.findall(r"^\s*EXPO_TOKEN:\s*(.*?)\s*$", text, re.MULTILINE)
        assert bindings and set(bindings) <= allowed, f"{path.name}: EXPO_TOKEN may only be `${{{{ secrets.EXPO_TOKEN }}}}`."
        assert not re.search(r"\$\{?EXPO_TOKEN", text), f"{path.name}: leave EXPO_TOKEN to the tools that read it."
        expressions = re.findall(r"\$\{\{[^}]*EXPO_TOKEN[^}]*\}\}", text.replace("{{ '{{' }}", "${{").replace("{{ '}}' }}", "}}"))
        assert {" ".join(e.split()) for e in expressions} <= {"${{ secrets.EXPO_TOKEN }}"}

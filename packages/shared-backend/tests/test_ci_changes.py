"""The single `changes` gate in ci.yml (.github/scripts/ci_changes.py).

It decides, once per pull request, which areas' CI to call. It may only ever skip work it is
certain is unrelated, so these tests pin both directions: relevant changes stay relevant, and
unrelated ones (phone-only, docs-only, another app) do not start a runner.
"""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path
from types import ModuleType

import pytest
import yaml
from platform_shared.infra import render as _render

_REPO_ROOT = Path(__file__).resolve().parents[3]
_WORKFLOWS = _REPO_ROOT / ".github" / "workflows"
_SCRIPT = _REPO_ROOT / ".github" / "scripts" / "ci_changes.py"
_GATED_APPS = ["mybookkeeper", "myjobhunter"]
_WEB_APPS = _render._list_apps(_REPO_ROOT)
# Apps with a phone app: their `mobile/` paths are carved out of the web CI.
_PHONE_APPS = [
    app for app in _WEB_APPS if _render.is_mobile_app(yaml.safe_load((_REPO_ROOT / "apps" / app / "app.yaml").read_text(encoding="utf-8")))
]
# Every other app: its web CI runs only when its own paths change (`_web_app_rules` in ci_changes.py).
_PATH_FILTERED_APPS = [app for app in _WEB_APPS if app not in (*_GATED_APPS, "mygamingassistant")]


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("ci_changes", _SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_ci = _load()


def _flags(*files: str) -> dict[str, str]:
    return _ci.compute(list(files))


class TestPhoneOnlyChanges:
    """Phone code has its own workflows (ci-mobile-<app>.yml): a PR that only changes it must not
    run the website/backend CI of the apps whose gates carve it out."""

    @pytest.mark.parametrize("app", _PHONE_APPS)
    def test_phone_only_change_is_not_relevant(self, app: str) -> None:
        flags = _flags(f"apps/{app}/mobile/src/App.tsx", "packages/shared-mobile/src/theme.ts")
        assert flags[app] == "false"

    @pytest.mark.parametrize("app", [*_GATED_APPS, "mygamingassistant"])
    @pytest.mark.parametrize(
        "changed",
        [
            "apps/{app}/backend/app/main.py",
            "apps/{app}/frontend/src/main.tsx",
            "packages/shared-backend/platform_shared/foo.py",
            "package-lock.json",
            ".github/workflows/ci-{app}.yml",
        ],
    )
    def test_web_or_shared_change_stays_relevant(self, app: str, changed: str) -> None:
        assert _flags(changed.format(app=app))[app] == "true"

    @pytest.mark.parametrize("app", _GATED_APPS)
    def test_phone_files_mixed_with_a_backend_file_stay_relevant(self, app: str) -> None:
        assert _flags(f"apps/{app}/mobile/src/App.tsx", f"apps/{app}/backend/app/main.py")[app] == "true"

    @pytest.mark.parametrize("app", _WEB_APPS)
    def test_an_unrelated_change_is_not_relevant(self, app: str) -> None:
        assert _flags("apps/someotherapp/backend/app/main.py")[app] == "false"

    def test_phone_change_still_runs_that_apps_mobile_ci(self) -> None:
        assert _flags("apps/myjobhunter/mobile/src/App.tsx")["mobile_myjobhunter"] == "true"
        assert _flags("apps/myjobhunter/mobile/src/App.tsx")["mobile_myrecipes"] == "false"

    def test_a_mygamingassistant_phone_change_runs_its_mobile_ci_and_no_other_apps(self) -> None:
        flags = _flags("apps/mygamingassistant/mobile/src/features/more/MoreScreen.tsx")
        assert flags["mobile_mygamingassistant"] == "true"
        assert flags["mobile_myjobhunter"] == "false"

    def test_a_mygamingassistant_api_client_change_runs_its_mobile_ci_and_its_website_ci(self) -> None:
        flags = _flags("apps/mygamingassistant/api-client/src/constants/companionGames.ts")
        assert flags["mobile_mygamingassistant"] == "true"
        assert flags["mygamingassistant"] == "true"

    def test_phone_source_change_runs_the_shared_scans_that_read_it(self) -> None:
        assert _flags("apps/mybookkeeper/mobile/src/features/x/Row.tsx")["mobile_foundation"] == "true"
        assert _flags("apps/mybookkeeper/mobile/__tests__/Row.test.tsx")["mobile_foundation"] == "false"

    @pytest.mark.parametrize("changed", ["infra/eas-cli/package.json", "infra/eas-cli/package-lock.json"])
    def test_an_eas_cli_bump_runs_the_job_that_installs_it(self, changed: str) -> None:
        flags = _flags(changed)
        assert flags["mobile_foundation"] == "true"
        assert flags["dependency_review"] == "true"


class TestGitHubPathSemantics:
    def test_a_later_negation_carves_a_file_out(self) -> None:
        assert not _ci.matches_paths(["apps/a/mobile/x.ts"], ["apps/a/**", "!apps/a/mobile/**"])

    def test_a_later_positive_pattern_wins_back_a_file(self) -> None:
        assert _ci.matches_paths(["apps/a/mobile/x.ts"], ["!apps/a/mobile/**", "apps/a/**"])

    def test_single_star_does_not_cross_directories(self) -> None:
        assert not _ci.matches_paths(["package.json.d/x"], ["package.json"])
        assert not _ci.matches_paths(["apps/a/b/c.py"], ["apps/*.py"])
        assert _ci.matches_paths(["apps/a/b/c.py"], ["apps/**"])


class TestMgaFrontendOnlyPr:
    """The measured case: an MGA-only PR must call MGA and little else."""

    def test_only_mga_and_the_always_checks_are_called(self) -> None:
        flags = _flags("apps/mygamingassistant/frontend/src/App.tsx")
        on = {name for name, value in flags.items() if value not in ("false", "[]")}
        assert on == {"mygamingassistant", "mygamingassistant_layout", "shared_backend", "codeql_languages"}
        assert json.loads(flags["codeql_languages"]) == ["javascript-typescript"]


_PUSHED_CIS = {
    path.stem: workflow[True]["push"]["paths"]
    for path in sorted(_WORKFLOWS.glob("ci-*.yml"))
    if "push" in (workflow := yaml.safe_load(path.read_text(encoding="utf-8")))[True]
}


@pytest.mark.parametrize("ci", _PUSHED_CIS)
def test_every_path_that_deploys_is_tested_on_the_pull_request(ci: str) -> None:
    """The run on main tests nothing itself, so a path only its trigger lists would deploy untested."""
    rules = _ci.PATH_RULES[ci.removeprefix("ci-").replace("-", "_")]
    missing = set(_PUSHED_CIS[ci]) - set(rules)
    assert not missing, f"{ci}.yml deploys on {sorted(missing)}, which ci_changes.py doesn't test"
    # A carve-out only the pull request has would skip the tests of something that deploys.
    carved = {rule for rule in rules if rule.startswith("!")} - set(_PUSHED_CIS[ci])
    assert not carved, f"{ci}.yml deploys on {sorted(carved)}, which ci_changes.py leaves out"


class TestMgaSim:
    """apps/mygamingassistant/sim ships in no web image yet, so it has a CI of its own and must
    not start the website CI, whose push run is what deploys the app."""

    @pytest.mark.parametrize(
        "changed",
        [
            "apps/mygamingassistant/sim/tests/protWarriorSmoke.test.ts",
            "apps/mygamingassistant/sim/vendor/simforever/src/simulator/index.ts",
            "apps/mygamingassistant/sim/package-lock.json",
        ],
    )
    def test_a_sim_change_runs_the_sim_ci_and_not_the_website_ci(self, changed: str) -> None:
        flags = _flags(changed)
        assert flags["mygamingassistant_sim"] == "true"
        assert flags["mygamingassistant"] == "false"

    def test_a_new_item_list_runs_the_sim_ci_too(self) -> None:
        flags = _flags("apps/mygamingassistant/api-client/src/wow/data/items/items.json")
        assert flags["mygamingassistant_sim"] == flags["mygamingassistant"] == "true"

    @pytest.mark.parametrize(
        "changed",
        [
            "apps/mygamingassistant/backend/app/schemas/wow/sim_results/sim_plan_submission.py",
            "apps/mygamingassistant/backend/app/core/wow_sim_results.py",
            "apps/mygamingassistant/backend/uv.lock",
        ],
    )
    def test_a_change_to_the_sim_post_schema_runs_the_sim_ci_too(self, changed: str) -> None:
        """The sim CI checks the runner's posts against that schema."""
        flags = _flags(changed)
        assert flags["mygamingassistant_sim"] == flags["mygamingassistant"] == "true"

    def test_a_website_change_does_not_start_the_sim_ci(self) -> None:
        assert _flags("apps/mygamingassistant/frontend/src/App.tsx")["mygamingassistant_sim"] == "false"



class TestSharedPackageChange:
    def test_a_shared_backend_change_reaches_every_web_app_and_python_checks(self) -> None:
        flags = _flags("packages/shared-backend/platform_shared/foo.py")
        assert all(flags[app] == "true" for app in _WEB_APPS)
        assert flags["shared_backend"] == flags["shared_frontend"] == flags["python_lint"] == "true"
        assert json.loads(flags["codeql_languages"]) == ["python"]


class TestBackendScaffold:
    """The backend-scaffold job installs a generated app with no lockfile, so a pull request
    runs it only where it can break; the nightly run and a weekly schedule cover the rest."""

    @pytest.mark.parametrize(
        "changed",
        [
            "packages/shared-backend/platform_shared/core/permissions.py",
            "packages/shared-backend/uv.lock",
            "infra/templates/scaffold/backend/app/core/permissions.py",
            "infra/templates/scaffold/backend/tests/test_app_boot.py",
            ".github/workflows/ci-shared-backend.yml",
            ".github/actions/generate-scaffold-app/action.yml",
        ],
    )
    def test_what_the_job_installs_or_runs_starts_it(self, changed: str) -> None:
        assert _flags(changed)["backend_scaffold"] == "true"

    @pytest.mark.parametrize(
        "changed",
        [
            "apps/myjobhunter/backend/app/main.py",
            "apps/mybookkeeper/frontend/src/App.tsx",
            "infra/templates/scaffold/frontend/src/App.tsx",
            "infra/templates/scaffold-mobile/package.json",
            "packages/shared-frontend/src/index.ts",
            "README.md",
        ],
    )
    def test_an_unrelated_change_does_not(self, changed: str) -> None:
        assert _flags(changed)["backend_scaffold"] == "false"

    def test_the_action_both_scaffold_jobs_use_starts_the_web_one_too(self) -> None:
        assert _flags(".github/actions/generate-scaffold-app/action.yml")["shared_frontend"] == "true"


class TestMyGamingAssistantLayout:
    """Which pull requests run the whole mocked browser suite. Playwright can't tell: a spec doesn't
    import the app code it tests."""

    @pytest.mark.parametrize(
        "changed",
        [
            "apps/mygamingassistant/frontend/src/App.tsx",
            "apps/mygamingassistant/frontend/src/hooks/useTheme.ts",
            "apps/mygamingassistant/frontend/e2e/mocked/theme-tokens.spec.ts",
            "apps/mygamingassistant/frontend/package.json",
            "apps/mygamingassistant/frontend/playwright.layout.config.ts",
            "apps/mygamingassistant/api-client/src/wow/data/items/items.json",
            "apps/mygamingassistant/backend/data/discord_emojis/tank.png",
            "apps/mygamingassistant/backend/data/raid_banners/banner.png",
            "packages/shared-frontend/src/index.ts",
            "packages/shared-core/src/index.ts",
            "package.json",
            "package-lock.json",
            ".github/workflows/ci-mygamingassistant.yml",
            ".github/workflows/ci.yml",
        ],
    )
    def test_what_the_website_is_built_from_runs_the_whole_suite(self, changed: str) -> None:
        flags = _flags(changed, "apps/mygamingassistant/backend/app/main.py")
        assert flags["mygamingassistant"] == flags["mygamingassistant_layout"] == "true"

    @pytest.mark.parametrize(
        "changed",
        ["apps/mygamingassistant/backend/app/main.py", "apps/mygamingassistant/docker-compose.yml", "packages/shared-backend/uv.lock"],
    )
    def test_any_other_change_to_the_area_runs_the_short_list(self, changed: str) -> None:
        flags = _flags(changed)
        assert flags["mygamingassistant"] == "true"
        assert flags["mygamingassistant_layout"] == "false"


class TestDocsOnlyPr:
    @pytest.mark.parametrize("changed", ["README.md", "docs/guide/ci.md", "NOTES.md"])
    def test_documentation_starts_no_suite(self, changed: str) -> None:
        flags = _flags(changed)
        assert {name: value for name, value in flags.items() if value not in ("false", "[]")} == {}

    @pytest.mark.parametrize(
        "changed",
        ["infra/templates/scaffold/CLAUDE.md", "packages/shared-backend/README.md", ".github/PULL_REQUEST_TEMPLATE.md"],
    )
    def test_markdown_the_conformance_suite_reads_still_runs_it(self, changed: str) -> None:
        assert _flags(changed)["shared_backend"] == "true"

    def test_docs_mixed_with_code_runs_the_suite(self) -> None:
        assert _flags("README.md", "scripts/check-file-size.py")["shared_backend"] == "true"


class TestCodeql:
    def test_python_only(self) -> None:
        assert json.loads(_flags("apps/myjobhunter/backend/app/main.py")["codeql_languages"]) == ["python"]

    def test_both_languages(self) -> None:
        flags = _flags("apps/myjobhunter/backend/app/main.py", "apps/myjobhunter/frontend/src/a.tsx")
        assert json.loads(flags["codeql_languages"]) == ["python", "javascript-typescript"]

    @pytest.mark.parametrize("changed", [".github/workflows/codeql.yml", ".github/codeql/codeql-config.yml"])
    def test_codeql_config_changes_rescan_everything(self, changed: str) -> None:
        assert json.loads(_flags(changed)["codeql_languages"]) == _ci.ALL_CODEQL_LANGUAGES


class TestDependencyReview:
    @pytest.mark.parametrize(
        "changed",
        ["package-lock.json", "apps/x/backend/requirements.txt", "apps/x/backend/uv.lock", ".github/workflows/ci.yml"],
    )
    def test_manifest_changes_run_it(self, changed: str) -> None:
        assert _flags(changed)["dependency_review"] == "true"

    def test_source_changes_do_not(self) -> None:
        assert _flags("apps/x/frontend/src/a.tsx")["dependency_review"] == "false"


class TestFailOpen:
    @pytest.mark.parametrize("changed", [".github/workflows/ci.yml", ".github/scripts/ci_changes.py"])
    def test_editing_the_ci_entry_point_runs_everything(self, changed: str) -> None:
        flags = _flags(changed)
        assert all(value in ("true", json.dumps(_ci.ALL_CODEQL_LANGUAGES)) for value in flags.values())

    def test_a_diff_failure_runs_everything(self, tmp_path: Path) -> None:
        output = tmp_path / "out"
        result = subprocess.run(
            [sys.executable, str(_SCRIPT)],
            env={"BASE_SHA": "0" * 40, "HEAD_SHA": "1" * 40, "GITHUB_OUTPUT": str(output), "PATH": os.environ["PATH"]},
            cwd=tmp_path,
            capture_output=True,
            text=True,
            check=False,
        )
        assert result.returncode == 0
        assert "mybookkeeper=true" in output.read_text()
        assert "running everything" in result.stdout


class TestCiYmlWiring:
    """ci.yml must call every reusable workflow, and the required check must be real."""

    _CI = yaml.safe_load((_WORKFLOWS / "ci.yml").read_text(encoding="utf-8"))

    @staticmethod
    def _callable_workflows() -> list[str]:
        callable_names = []
        for path in sorted(_WORKFLOWS.glob("*.yml")):
            # A leading underscore marks a part the area workflows share.
            if path.name == "ci.yml" or path.name.startswith("_"):
                continue
            if "workflow_call" in yaml.safe_load(path.read_text(encoding="utf-8"))[True]:
                callable_names.append(path.name)
        return callable_names

    def test_every_reusable_workflow_is_called_from_ci_yml(self) -> None:
        called = {
            job["uses"].rsplit("/", 1)[-1] for job in self._CI["jobs"].values() if "uses" in job
        }
        assert set(self._callable_workflows()) == called

    def test_no_reusable_workflow_still_triggers_on_pull_request(self) -> None:
        for name in self._callable_workflows():
            triggers = yaml.safe_load((_WORKFLOWS / name).read_text(encoding="utf-8"))[True]
            assert "pull_request" not in triggers, f"{name} would run twice on a PR (directly and via ci.yml)."

    def test_every_call_is_gated_by_a_flag_the_script_emits(self) -> None:
        outputs = set(self._CI["jobs"]["changes"]["outputs"])
        emitted = set(_ci.compute([]))
        assert outputs == emitted
        for job_id, job in self._CI["jobs"].items():
            if "uses" in job:
                assert job["needs"] == "changes", job_id
                assert "!cancelled()" in job["if"], f"{job_id}: a failed gate must still run the job."

    @pytest.mark.parametrize("workflow", sorted(p.name for p in _WORKFLOWS.glob("ci-mobile-*.yml")))
    def test_every_mobile_app_has_a_rule_and_a_call(self, workflow: str) -> None:
        app = workflow.removeprefix("ci-mobile-").removesuffix(".yml")
        assert f"mobile_{app}" in _ci.PATH_RULES, f"Add mobile_{app} to PATH_RULES in .github/scripts/ci_changes.py."
        assert f"mobile-{app}" in self._CI["jobs"], f"Call {workflow} from ci.yml."

    def test_ci_gate_needs_every_job(self) -> None:
        """`ci-gate` is the only required check, so a job it doesn't wait for can fail and still merge."""
        jobs = self._CI["jobs"]
        gate = jobs["ci-gate"]
        assert set(gate["needs"]) == set(jobs) - {"ci-gate"}
        assert gate["if"] == "${{ always() }}"

    @pytest.mark.parametrize(
        ("results", "passes"),
        [
            ({"changes": "success", "mygamingassistant": "success", "mybookkeeper": "skipped"}, True),
            ({"changes": "success", "mygamingassistant": "failure"}, False),
            ({"changes": "success", "codeql": "cancelled"}, False),
            ({"changes": "skipped", "mygamingassistant": "skipped"}, False),
            ({"changes": "failure", "mygamingassistant": "success"}, False),
        ],
    )
    def test_ci_gate_verdict(self, results: dict[str, str], passes: bool) -> None:
        step = self._CI["jobs"]["ci-gate"]["steps"][0]
        script = step["run"].split("<<'PY'\n", 1)[1].rsplit("PY", 1)[0]
        needs = {job: {"result": result} for job, result in results.items()}
        out = subprocess.run(
            [sys.executable, "-c", script],
            env={**os.environ, "NEEDS": json.dumps(needs)},
            capture_output=True,
            text=True,
        )
        assert (out.returncode == 0) is passes, out.stdout + out.stderr

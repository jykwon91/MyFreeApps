"""Unit tests for platform_shared.infra.render: _build_permissions_policy and the
registry_images guard.

These tests are intentionally narrow — they only cover the new helper, not the
full render pipeline (that's covered by TestInfraTemplateDrift in
test_conformance_edge.py via the diff_app call).
"""
from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any

import pytest
import yaml

from platform_shared.infra import new_app
from platform_shared.infra.render import (
    _PERMISSIONS_POLICY_FEATURES,
    _build_permissions_policy,
    _list_apps,
    _load_app_config,
    has_automated_mobile_update,
    has_mobile_release,
    has_phone_sign_in,
    has_rendered_ci,
    render_app,
)


class TestBuildPermissionsPolicy:
    def test_default_all_deny(self) -> None:
        """Empty self_allow → every feature gets ()."""
        result = _build_permissions_policy([])
        for feature in _PERMISSIONS_POLICY_FEATURES:
            assert f"{feature}=()" in result, (
                f"feature '{feature}' should be denied but was not in: {result}"
            )
        assert "(self)" not in result

    def test_microphone_self_allow(self) -> None:
        """[microphone] → microphone=(self), all others ()."""
        result = _build_permissions_policy(["microphone"])
        assert "microphone=(self)" in result
        for feature in _PERMISSIONS_POLICY_FEATURES:
            if feature != "microphone":
                assert f"{feature}=()" in result, (
                    f"feature '{feature}' should be denied but was not in: {result}"
                )

    def test_multiple_self_allows(self) -> None:
        """Multiple features can all be self-allowed simultaneously."""
        result = _build_permissions_policy(["microphone", "camera"])
        assert "microphone=(self)" in result
        assert "camera=(self)" in result
        for feature in _PERMISSIONS_POLICY_FEATURES:
            if feature not in {"microphone", "camera"}:
                assert f"{feature}=()" in result

    def test_all_features_self_allow(self) -> None:
        """Every feature can be self-allowed at once."""
        result = _build_permissions_policy(list(_PERMISSIONS_POLICY_FEATURES))
        assert "()" not in result
        for feature in _PERMISSIONS_POLICY_FEATURES:
            assert f"{feature}=(self)" in result

    def test_unknown_feature_raises(self) -> None:
        """A typo or unknown feature name raises ValueError."""
        with pytest.raises(ValueError, match="unknown feature"):
            _build_permissions_policy(["microphone", "bluetooth"])

    def test_unknown_feature_error_lists_known_features(self) -> None:
        """The error message names the allowed features so the operator knows what to fix."""
        with pytest.raises(ValueError) as exc_info:
            _build_permissions_policy(["webhid"])
        msg = str(exc_info.value)
        assert "webhid" in msg
        assert "microphone" in msg  # sample of a known feature present in the error

    def test_canonical_order_preserved(self) -> None:
        """The output preserves _PERMISSIONS_POLICY_FEATURES order regardless of
        self_allow input order."""
        result = _build_permissions_policy(["browsing-topics", "accelerometer"])
        parts = [p.split("=")[0] for p in result.split(", ")]
        assert parts == list(_PERMISSIONS_POLICY_FEATURES)

    def test_matches_previously_hardcoded_string(self) -> None:
        """With an empty self_allow list the output must exactly match the string
        that was previously hardcoded in Caddyfile.docker.j2, preserving the
        byte-identical guarantee for existing apps."""
        expected = (
            "accelerometer=(), camera=(), geolocation=(), gyroscope=(), "
            "magnetometer=(), microphone=(), payment=(), usb=(), "
            "interest-cohort=(), browsing-topics=()"
        )
        assert _build_permissions_policy([]) == expected


def test_render_refuses_an_on_vps_build(tmp_path: Path) -> None:
    """An on-VPS build would read its build context from the shared checkout,
    not the commit the app's CI passed, so only registry apps render."""
    real_root = Path(__file__).resolve().parents[3]
    app_dir = tmp_path / "apps" / "myrecipes"
    app_dir.mkdir(parents=True)
    config = (real_root / "apps" / "myrecipes" / "app.yaml").read_text("utf-8")
    (app_dir / "app.yaml").write_text(
        config.replace("registry_images: true", "registry_images: false"), "utf-8",
    )
    with pytest.raises(ValueError, match="registry_images must be true"):
        render_app(tmp_path, "myrecipes", write=False)


class TestHasPhoneSignIn:
    @pytest.mark.parametrize(
        ("config", "expected"),
        [
            ({}, False),
            ({"mobile": False}, False),
            ({"mobile": True}, True),
            ({"mobile": True, "mobile_sign_in": True}, True),
            ({"mobile": True, "mobile_sign_in": False}, False),
        ],
    )
    def test_reads_the_flags(self, config: dict[str, object], expected: bool) -> None:
        assert has_phone_sign_in(config) is expected

    def test_a_non_bool_is_a_typo(self) -> None:
        with pytest.raises(ValueError, match="mobile_sign_in must be true/false"):
            has_phone_sign_in({"mobile": True, "mobile_sign_in": "no"})

    @pytest.mark.parametrize("value", [True, False])
    def test_means_nothing_without_a_phone_app(self, value: bool) -> None:
        with pytest.raises(ValueError, match="only for an app with mobile: true"):
            has_phone_sign_in({"mobile_sign_in": value})


_REAL_ROOT = Path(__file__).resolve().parents[3]
# Templates never render from installed packages. Copying scaffold-mobile's node_modules (TypeScript,
# with .bin symlinks) per test is slow and races any install running in the checkout at the time.
_NO_NODE_MODULES = shutil.ignore_patterns("node_modules")
# Apps whose pull-request CI has jobs of its own, so it stays a hand-written workflow. A new app
# renders its CI (`rendered_ci: true`, which new_app writes) and never joins this set.
_HAND_WRITTEN_CI = {
    "mybookkeeper": "separate frontend-checks and frontend-tests jobs, no caddy-image job",
    "myjobhunter": "its own backend env and test layout; moves onto the template once they are reconciled",
    "mygamingassistant": "separate frontend-lint and frontend-test jobs, serve-only bundle",
    "mylanguagetutor": "a second mocked E2E run (the session-start check) and a separate test step",
}


@pytest.fixture
def ci_repo(tmp_path: Path) -> Path:
    shutil.copytree(_REAL_ROOT / "infra" / "templates", tmp_path / "infra" / "templates", ignore=_NO_NODE_MODULES)
    app_dir = tmp_path / "apps" / "myquicklist"
    app_dir.mkdir(parents=True)
    shutil.copy(_REAL_ROOT / "apps" / "myquicklist" / "app.yaml", app_dir / "app.yaml")
    (app_dir / "frontend").mkdir()
    shutil.copy(_REAL_ROOT / "apps" / "myquicklist" / "frontend" / "index.html", app_dir / "frontend" / "index.html")
    return tmp_path


def _rendered_ci(repo: Path) -> dict[str, Any]:
    rendered, _current = render_app(repo, "myquicklist", write=False)[".github/workflows/ci-myquicklist.yml"]
    return {"text": rendered, "yaml": yaml.safe_load(rendered)}


class TestAppList:
    def test_every_apps_folder_has_an_app_yaml(self) -> None:
        folders = {p.name for p in (_REAL_ROOT / "apps").iterdir() if p.is_dir() and p.name != "node_modules"}
        assert folders == set(_list_apps(_REAL_ROOT)), (
            "an apps/* folder without app.yaml is dropped from every derived app list (and every conformance test)"
        )


class TestRenderedCi:
    def test_every_app_renders_its_ci_or_is_a_listed_exception(self) -> None:
        apps = _list_apps(_REAL_ROOT)
        rendered = {app for app in apps if has_rendered_ci(_load_app_config(_REAL_ROOT, app))}
        assert set(apps) - rendered == set(_HAND_WRITTEN_CI), (
            "set `rendered_ci: true` in the app's app.yaml and run render, or list the app in _HAND_WRITTEN_CI with why"
        )

    def test_the_workflow_runs_every_check_the_apps_share(self, ci_repo: Path) -> None:
        workflow = _rendered_ci(ci_repo)["yaml"]
        assert set(workflow["jobs"]) == {
            "backend-deps-resolve", "backend-tests", "frontend-build", "frontend-layout-e2e", "caddy-image",
            "merged-pr-passed",
        }
        assert workflow["name"] == "MyQuickList CI"
        assert workflow["jobs"]["backend-tests"]["services"]["postgres"]["image"] == "postgres:16"

    def test_a_phone_app_leaves_its_phone_files_out_of_the_website_ci(self, ci_repo: Path) -> None:
        paths = _rendered_ci(ci_repo)["yaml"][True]["push"]["paths"]
        assert "!apps/myquicklist/mobile/**" in paths
        assert "!packages/shared-mobile/**" in paths

    def test_an_app_without_a_phone_app_does_not(self, ci_repo: Path) -> None:
        app_yaml = ci_repo / "apps" / "myquicklist" / "app.yaml"
        text = app_yaml.read_text("utf-8").replace("mobile: true\n", "").replace("mobile_release: true\n", "")
        app_yaml.write_text(text, "utf-8")
        paths = _rendered_ci(ci_repo)["yaml"][True]["push"]["paths"]
        assert not [p for p in paths if p.startswith("!")]

    def test_an_app_that_is_deployed_by_hand_runs_nothing_on_a_push(self, ci_repo: Path) -> None:
        app_yaml = ci_repo / "apps" / "myquicklist" / "app.yaml"
        app_yaml.write_text(app_yaml.read_text("utf-8").replace("automated_deploy: true", "automated_deploy: false"), "utf-8")
        workflow = _rendered_ci(ci_repo)["yaml"]
        assert set(workflow[True]) == {"workflow_call"}
        assert "merged-pr-passed" not in workflow["jobs"]
        assert not [job for job, body in workflow["jobs"].items() if "if" in body]

    def test_the_api_client_is_checked_when_the_app_has_one(self, ci_repo: Path) -> None:
        client = ci_repo / "apps" / "myquicklist" / "api-client"
        client.mkdir()
        (client / "package.json").write_text("{}", "utf-8")
        text = _rendered_ci(ci_repo)["text"]
        assert "npm test --workspace=@myquicklist/api-client" in text
        assert "name: Test frontend" not in text

    def test_github_expressions_survive_rendering(self, ci_repo: Path) -> None:
        text = _rendered_ci(ci_repo)["text"]
        assert "${{ github.event_name == 'pull_request' && github.ref || format('{0}-{1}', github.event_name, github.sha) }}" in text
        assert "${{ hashFiles('package-lock.json') }}" in text

    def test_a_flag_that_isnt_a_bool_fails_the_render(self, ci_repo: Path) -> None:
        app_yaml = ci_repo / "apps" / "myquicklist" / "app.yaml"
        app_yaml.write_text(app_yaml.read_text("utf-8").replace("rendered_ci: true", 'rendered_ci: "yes"'), "utf-8")
        with pytest.raises(ValueError, match="rendered_ci must be true/false"):
            render_app(ci_repo, "myquicklist", write=False)

    def test_an_app_without_the_flag_has_no_ci_rendered(self, ci_repo: Path) -> None:
        app_yaml = ci_repo / "apps" / "myquicklist" / "app.yaml"
        app_yaml.write_text(app_yaml.read_text("utf-8").replace("rendered_ci: true\n", ""), "utf-8")
        assert ".github/workflows/ci-myquicklist.yml" not in render_app(ci_repo, "myquicklist", write=False)

    def test_the_next_steps_name_every_file_a_rendered_ci_needs_wiring_into(self) -> None:
        steps = new_app.ci_wiring_steps("ciprobe")
        assert ".github/workflows/ci.yml" in steps and ".github/scripts/ci_changes.py" in steps
        assert "ci-ciprobe.yml" in steps and "steps.filter.outputs.ciprobe" in steps
        assert '"ciprobe": [*_web_app_rules("ciprobe", phone_excluded=False)' in steps
        assert "ci-gate" in steps
        assert ".github/workflows/nightly.yml" in steps

    def test_a_new_app_starts_with_rendered_ci(self, tmp_path: Path) -> None:
        shutil.copytree(_REAL_ROOT / "infra" / "templates", tmp_path / "infra" / "templates", ignore=_NO_NODE_MODULES)
        new_app.scaffold_app(
            slug="ciprobe", display_name="CiProbe", api_port=18901, caddy_host_port=18902, frontend_port=15901,
            repo_root=tmp_path, skip_render=True, skip_uv=True, skip_npm=True,
        )
        assert has_rendered_ci(_load_app_config(tmp_path, "ciprobe"))


class TestMobileRelease:
    """`mobile_release: true` renders the OTA and store-release workflows; nothing else does."""

    _UPDATE = ".github/workflows/mobile-update-myquicklist.yml"
    _RELEASE = ".github/workflows/mobile-release-myquicklist.yml"

    @pytest.mark.parametrize(
        ("config", "expected"),
        [({}, False), ({"mobile": True}, False), ({"mobile": True, "mobile_release": True}, True)],
    )
    def test_reads_the_flag(self, config: dict[str, object], expected: bool) -> None:
        assert has_mobile_release(config) is expected

    def test_a_non_bool_is_a_typo(self) -> None:
        with pytest.raises(ValueError, match="mobile_release must be true/false"):
            has_mobile_release({"mobile": True, "mobile_release": "yes"})

    def test_needs_a_phone_app(self) -> None:
        with pytest.raises(ValueError, match="only for an app with mobile: true"):
            has_mobile_release({"mobile_release": True})

    def test_renders_both_workflows_for_the_app(self, ci_repo: Path) -> None:
        rendered = render_app(ci_repo, "myquicklist", write=False)
        update = yaml.safe_load(rendered[self._UPDATE][0])
        release = yaml.safe_load(rendered[self._RELEASE][0])
        assert update["name"] == "Update MyQuickList app (OTA)"
        assert update[True]["workflow_run"]["workflows"] == ["MyQuickList Mobile CI"]
        assert update["env"]["RELEASE_WORKFLOW"] == release["name"] == "Release MyQuickList app"
        assert set(release[True]) == {"workflow_dispatch"}
        assert release[True]["workflow_dispatch"]["inputs"]["android"]["default"] is False

    @pytest.mark.parametrize(
        ("config", "expected"),
        [({}, True), ({"mobile": True, "mobile_release": True}, True),
         ({"mobile": True, "mobile_release": True, "automated_mobile_update": False}, False)],
    )
    def test_reads_the_automatic_update_flag(self, config: dict[str, object], expected: bool) -> None:
        assert has_automated_mobile_update(config) is expected

    def test_the_automatic_update_flag_must_be_a_bool(self) -> None:
        with pytest.raises(ValueError, match="automated_mobile_update must be true/false"):
            has_automated_mobile_update({"mobile": True, "mobile_release": True, "automated_mobile_update": "no"})

    def test_the_automatic_update_flag_needs_mobile_release(self) -> None:
        with pytest.raises(ValueError, match="only for an app with mobile_release: true"):
            has_automated_mobile_update({"mobile": True, "automated_mobile_update": False})

    def test_the_default_renders_the_checked_in_workflow_byte_for_byte(self) -> None:
        """The flag changes nothing for an app that doesn't set it: MyQuickList's workflow is exactly what is committed."""
        rendered, committed = render_app(_REAL_ROOT, "myquicklist", write=False)[self._UPDATE]
        assert "automated_mobile_update" not in (_REAL_ROOT / "apps" / "myquicklist" / "app.yaml").read_text("utf-8")
        assert rendered == committed == (_REAL_ROOT / self._UPDATE).read_text("utf-8")

    def test_false_leaves_only_the_manual_trigger_and_changes_nothing_else(self, ci_repo: Path) -> None:
        automatic = render_app(ci_repo, "myquicklist", write=False)[self._UPDATE][0]
        app_yaml = ci_repo / "apps" / "myquicklist" / "app.yaml"
        app_yaml.write_text(app_yaml.read_text("utf-8") + "automated_mobile_update: false\n", "utf-8")
        manual = render_app(ci_repo, "myquicklist", write=False)[self._UPDATE][0]
        parsed = yaml.safe_load(manual)
        assert set(parsed[True]) == {"workflow_dispatch"}
        # Everything but the trigger block (and its comment) is the same: gate, environment, steps.
        assert yaml.safe_load(automatic)["jobs"] == parsed["jobs"]
        assert {key: value for key, value in yaml.safe_load(automatic).items() if key != True} == {
            key: value for key, value in parsed.items() if key != True
        }

    def test_an_app_without_the_flag_renders_neither(self, ci_repo: Path) -> None:
        app_yaml = ci_repo / "apps" / "myquicklist" / "app.yaml"
        app_yaml.write_text(app_yaml.read_text("utf-8").replace("mobile_release: true\n", ""), "utf-8")
        rendered = render_app(ci_repo, "myquicklist", write=False)
        assert self._UPDATE not in rendered and self._RELEASE not in rendered

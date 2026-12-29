"""new_mobile wires a new phone app into CI, Dependabot and the backend, and drops sign-up for a single-user app."""
from __future__ import annotations

import ast
import importlib.util
import shutil
from pathlib import Path
from types import ModuleType

import pytest
import yaml

from platform_shared.infra import new_mobile, new_mobile_single_user, new_mobile_wiring, render
from platform_shared.infra.new_app import ScaffoldError
from platform_shared.infra.new_mobile import scaffold_mobile

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SLUG = "fakeapp"
_WIRED_FILES = (".github/workflows/ci.yml", ".github/scripts/ci_changes.py", ".github/workflows/nightly.yml", ".github/dependabot.yml")
_REAL_SLUG = "mypizzatracker"  # its real main.py and CI rule are the shapes the generator must handle
_SINGLE_USER_ROUTES = 'export const routes: RouteObject[] = [{ path: "/login" }, { path: "/orders" }];'
_PYTEST_FIXTURES = {"monkeypatch", "tmp_path", "capsys", "caplog"}
_TEMPLATE_TESTS = _REPO_ROOT / "infra" / "templates" / "scaffold-mobile-backend" / "tests"
_OPEN_ROUTES = 'export const routes: RouteObject[] = [{ path: "/login" }, { path: "/register" }];'


def _build_repo(tmp_path: Path, routes: str) -> Path:
    shutil.copytree(_REPO_ROOT / "infra" / "templates", tmp_path / "infra" / "templates")
    for rel in _WIRED_FILES:
        (tmp_path / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(_REPO_ROOT / rel, tmp_path / rel)
    # A web rule in the shape of an app that has no phone app yet, as MyPizzaTracker's is today.
    ci_changes = tmp_path / ".github" / "scripts" / "ci_changes.py"
    ci_changes.write_text(
        ci_changes.read_text("utf-8").replace(
            '    "myquicklist": _web_app_rules("myquicklist"),\n',
            '    "myquicklist": _web_app_rules("myquicklist"),\n'
            f'    # No mobile app yet, so only the shared phone package is carved out.\n'
            f'    "{_SLUG}": [*_web_app_rules("{_SLUG}", phone_excluded=False), "!packages/shared-mobile/**"],\n',
            1,
        ),
        "utf-8",
    )
    app_dir = tmp_path / "apps" / _SLUG
    config = yaml.safe_load((_REPO_ROOT / "apps" / _REAL_SLUG / "app.yaml").read_text("utf-8"))
    config.pop("mobile", None)
    config.update(app_slug=_SLUG, app_display_name="Fake App", automated_deploy=True)  # as new_app writes it
    app_dir.mkdir(parents=True)
    (app_dir / "app.yaml").write_text(yaml.safe_dump(config, sort_keys=False), "utf-8")
    page = app_dir / "frontend" / "src" / "routes.tsx"
    page.parent.mkdir(parents=True)
    page.write_text(routes, "utf-8")
    shutil.copy(_REPO_ROOT / "infra" / "templates" / "scaffold" / "frontend" / "index.html", app_dir / "frontend" / "index.html")
    shutil.copytree(_REPO_ROOT / "infra" / "templates" / "scaffold" / "backend", app_dir / "backend")
    return tmp_path


@pytest.fixture
def single_user_repo(tmp_path: Path) -> Path:
    return _build_repo(tmp_path, _SINGLE_USER_ROUTES)


def _generate(repo: Path) -> dict[str, object]:
    return scaffold_mobile(slug=_SLUG, repo_root=repo, skip_render=True, skip_npm=True)


def _fixture_names(tree: ast.Module) -> set[str]:
    return {
        node.name
        for node in tree.body
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef)
        and any("fixture" in ast.unparse(decorator) for decorator in node.decorator_list)
    }


def _unresolved_fixtures(test_file: Path, conftest: Path) -> set[str]:
    """Fixtures a test function asks for that neither the file, its conftest nor pytest provides."""
    test_tree = ast.parse(test_file.read_text("utf-8"))
    provided = _fixture_names(test_tree) | _fixture_names(ast.parse(conftest.read_text("utf-8"))) | _PYTEST_FIXTURES
    asked = {
        argument.arg
        for node in test_tree.body
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.name.startswith("test_")
        for argument in node.args.args
    }
    return asked - provided


def _ci_changes(repo: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location("wired_ci_changes", repo / ".github" / "scripts" / "ci_changes.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TestSingleUserSignIn:
    def test_has_no_sign_up_screen(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        mobile = single_user_repo / "apps" / _SLUG / "mobile"

        assert not (mobile / "app" / "register.tsx").exists()
        assert 'registration="invite_only"' in (mobile / "app" / "sign-in.tsx").read_text("utf-8")
        assert "onCreateAccount" not in (mobile / "app" / "sign-in.tsx").read_text("utf-8")
        assert "register" not in (mobile / "src" / "features" / "account" / "RootStack.tsx").read_text("utf-8")
        assert "toBeNull" in (mobile / "__tests__" / "signIn.test.tsx").read_text("utf-8")

    def test_an_app_with_a_register_route_keeps_it(self, tmp_path: Path) -> None:
        repo = _build_repo(tmp_path, _OPEN_ROUTES)
        _generate(repo)
        mobile = repo / "apps" / _SLUG / "mobile"

        assert (mobile / "app" / "register.tsx").is_file()
        assert "onCreateAccount" in (mobile / "app" / "sign-in.tsx").read_text("utf-8")

    def test_a_template_that_moved_fails_loudly(self, single_user_repo: Path) -> None:
        sign_in = single_user_repo / "infra" / "templates" / "scaffold-mobile" / "app" / "sign-in.tsx"
        sign_in.write_text(sign_in.read_text("utf-8").replace('onCreateAccount={() => router.push("/register")}', ""), "utf-8")
        with pytest.raises(ScaffoldError, match="no longer has the text"):
            _generate(single_user_repo)
        assert not (single_user_repo / "apps" / _SLUG / "mobile").exists()

    def test_is_single_user_reads_the_route_set(self) -> None:
        assert new_mobile_single_user.is_single_user({"/login"})
        assert not new_mobile_single_user.is_single_user({"/login", "/register"})


class TestRepoWiring:
    def test_ci_workflow_runs_the_phone_job_and_the_gate_waits_for_it(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        workflow = yaml.safe_load((single_user_repo / ".github" / "workflows" / "ci.yml").read_text("utf-8"))
        job = workflow["jobs"][f"mobile-{_SLUG}"]

        assert job["uses"] == f"./.github/workflows/ci-mobile-{_SLUG}.yml"
        assert f"needs.changes.outputs.mobile_{_SLUG}" in job["if"]
        assert f"mobile-{_SLUG}" in workflow["jobs"]["ci-gate"]["needs"]
        assert f"mobile_{_SLUG}" in workflow["jobs"]["changes"]["outputs"]

    def test_the_nightly_run_tests_the_phone_app_and_reports_it(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        jobs = yaml.safe_load((single_user_repo / ".github" / "workflows" / "nightly.yml").read_text("utf-8"))["jobs"]

        assert jobs[f"mobile-{_SLUG}"] == {**jobs["mobile-myquicklist"], "uses": f"./.github/workflows/ci-mobile-{_SLUG}.yml"}
        assert f"mobile-{_SLUG}" in jobs["report"]["needs"]

    def test_ci_changes_runs_phone_ci_for_phone_files_and_not_web_ci(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        compute = _ci_changes(single_user_repo).compute

        phone_only = compute([f"apps/{_SLUG}/mobile/src/App.tsx"])
        assert phone_only[f"mobile_{_SLUG}"] == "true"
        assert phone_only[_SLUG] == "false"
        assert compute([f"apps/{_SLUG}/backend/app/main.py"])[_SLUG] == "true"

    def test_dependabot_watches_the_phone_app(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        entries = yaml.safe_load((single_user_repo / ".github" / "dependabot.yml").read_text("utf-8"))["updates"]
        entry = next(e for e in entries if e["directory"] == f"/apps/{_SLUG}/mobile")

        assert entry["package-ecosystem"] == "npm"
        assert entry["labels"] == ["dependencies", "npm", _SLUG]
        assert {"dependency-name": "expo"} in entry["ignore"]

    def test_backend_gets_the_phone_sign_in_routes_and_their_test(self, single_user_repo: Path) -> None:
        summary = _generate(single_user_repo)
        backend = single_user_repo / "apps" / _SLUG / "backend"
        main = (backend / "app" / "main.py").read_text("utf-8")

        assert (backend / "app" / "api" / "mobile_auth.py").read_text("utf-8") == (
            _REPO_ROOT / "apps" / "mybookkeeper" / "backend" / "app" / "api" / "mobile_auth.py"
        ).read_text("utf-8")
        assert (backend / "tests" / "test_mobile_auth.py").read_text("utf-8") == (_TEMPLATE_TESTS / "single_user" / "test_mobile_auth.py").read_text("utf-8")
        assert "from app.api import account, admin, client_errors, health, mobile_auth, totp" in main
        assert main.count("app.include_router(mobile_auth.router)") == 1
        assert f"apps/{_SLUG}/backend/app/main.py" in summary["wired"]

    def test_an_app_without_phone_sign_in_gets_no_backend_routes(self, single_user_repo: Path) -> None:
        app_yaml = single_user_repo / "apps" / _SLUG / "app.yaml"
        app_yaml.write_text(app_yaml.read_text("utf-8") + "mobile_sign_in: false\n", "utf-8")
        _generate(single_user_repo)

        assert not (single_user_repo / "apps" / _SLUG / "backend" / "app" / "api" / "mobile_auth.py").exists()

    def test_running_it_again_changes_nothing(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        saved: dict[Path, str | None] = {}

        assert new_mobile_wiring.wire_repo(single_user_repo, _SLUG, phone_sign_in=True, single_user=True, saved=saved) == []
        assert saved == {}

    @pytest.mark.parametrize(
        ("rel", "anchor"),
        [
            (".github/workflows/ci.yml", "  # The one required status check"),
            (".github/scripts/ci_changes.py", '    "mobile_foundation": ['),
            (".github/workflows/nightly.yml", "  report:"),
            (".github/dependabot.yml", 'directory: "/infra/templates/scaffold-mobile"'),
            (f"apps/{_SLUG}/backend/app/main.py", "app.include_router(totp.router)"),
        ],
    )
    def test_a_file_that_moved_fails_and_leaves_nothing_changed(self, single_user_repo: Path, rel: str, anchor: str) -> None:
        path = single_user_repo / rel
        assert anchor in path.read_text("utf-8")
        path.write_text(path.read_text("utf-8").replace(anchor, "# gone"), "utf-8")
        before = {p: p.read_bytes() for p in single_user_repo.rglob("*") if p.is_file()}

        with pytest.raises(ScaffoldError, match="nothing changed"):
            _generate(single_user_repo)

        assert {p: p.read_bytes() for p in single_user_repo.rglob("*") if p.is_file()} == before


class TestBackendTestVariant:
    def test_an_open_sign_up_app_gets_the_user_factory_variant(self, tmp_path: Path) -> None:
        repo = _build_repo(tmp_path, _OPEN_ROUTES)
        _generate(repo)
        copied = (repo / "apps" / _SLUG / "backend" / "tests" / "test_mobile_auth.py").read_text("utf-8")

        assert copied == (_TEMPLATE_TESTS / "test_mobile_auth.py").read_text("utf-8")
        assert "user_factory" in copied

    def test_a_single_user_app_gets_the_variant_that_builds_its_own_operator(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        copied = (single_user_repo / "apps" / _SLUG / "backend" / "tests" / "test_mobile_auth.py").read_text("utf-8")

        assert copied == (_TEMPLATE_TESTS / "single_user" / "test_mobile_auth.py").read_text("utf-8")
        assert "user_factory" not in copied

    def test_every_fixture_the_copied_test_uses_exists_in_the_generated_backend(self, single_user_repo: Path) -> None:
        _generate(single_user_repo)
        backend_tests = single_user_repo / "apps" / _SLUG / "backend" / "tests"
        assert _unresolved_fixtures(backend_tests / "test_mobile_auth.py", backend_tests / "conftest.py") == set()

    def test_the_check_catches_the_open_variant_in_a_backend_without_user_factory(self, single_user_repo: Path) -> None:
        conftest = single_user_repo / "apps" / _SLUG / "backend" / "tests" / "conftest.py"
        assert _unresolved_fixtures(_TEMPLATE_TESTS / "test_mobile_auth.py", conftest) == {"user_factory"}

    def test_the_templates_are_pinned_to_the_apps_that_share_them(self) -> None:
        single_user = (_TEMPLATE_TESTS / "single_user" / "test_mobile_auth.py").read_text("utf-8")
        assert single_user == (_REPO_ROOT / "apps" / "myquicklist" / "backend" / "tests" / "test_mobile_auth.py").read_text("utf-8")


class TestRenderedCi:
    def test_the_apps_ci_workflow_gets_its_phone_carve_out_from_the_template_not_by_editing_it(self, single_user_repo: Path) -> None:
        assert (_REPO_ROOT / "apps" / _REAL_SLUG / "app.yaml").read_text("utf-8").count("rendered_ci: true") == 1
        scaffold_mobile(slug=_SLUG, repo_root=single_user_repo, skip_render=False, skip_npm=True)
        workflow = (single_user_repo / ".github" / "workflows" / f"ci-{_SLUG}.yml").read_text("utf-8")

        assert workflow.startswith("# GENERATED FROM infra/templates/.github/workflows/ci.yml.j2")
        assert f"      - '!apps/{_SLUG}/mobile/**'\n" in workflow
        assert "      - '!packages/shared-mobile/**'\n" in workflow
        assert render.diff_app(single_user_repo, _SLUG) == []


class TestMainImport:
    def test_a_wrapped_import_like_mypizzatrackers_gets_mobile_auth_in_order(self) -> None:
        real = (_REPO_ROOT / "apps" / _REAL_SLUG / "backend" / "app" / "main.py").read_text("utf-8")
        assert "from app.api import (\n" in real

        wired = new_mobile_wiring._wire_main(real, Path("main.py"))

        assert "    menu,\n    mobile_auth,\n    public,\n" in wired
        assert wired.count("app.include_router(mobile_auth.router)") == 1
        assert new_mobile_wiring._wire_main(wired, Path("main.py")) == wired

    def test_a_single_line_import_stays_on_one_line(self) -> None:
        text = "from app.api import account, health, totp\napp.include_router(totp.router)\n"
        assert "from app.api import account, health, mobile_auth, totp\n" in new_mobile_wiring._wire_main(text, Path("m.py"))

    def test_no_import_fails_loudly(self) -> None:
        with pytest.raises(ScaffoldError, match="no `from app.api import"):
            new_mobile_wiring._wire_main("app.include_router(totp.router)\n", Path("m.py"))


def test_dependabot_copy_is_one_entry_with_one_blank_line_around_it() -> None:
    text = (_REPO_ROOT / ".github" / "dependabot.yml").read_text("utf-8")
    wired = new_mobile_wiring._wire_dependabot(text, _SLUG)

    assert "\n\n\n" not in wired
    assert wired.count('directory: "/apps/fakeapp/mobile"') == 1


@pytest.mark.parametrize(("routes", "mentions_sign_up"), [(_SINGLE_USER_ROUTES, False), (_OPEN_ROUTES, True)])
def test_the_next_steps_fit_the_app(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], routes: str, mentions_sign_up: bool
) -> None:
    repo = _build_repo(tmp_path, routes)
    monkeypatch.setattr(new_mobile._new_app, "_repo_root", lambda: repo)
    monkeypatch.setattr("sys.argv", ["new_mobile", _SLUG, "--skip-render", "--skip-npm"])

    assert new_mobile._cli() == 0
    out = capsys.readouterr().out

    assert ("phone sign-up and password reset need it" in out) is mentions_sign_up
    assert "password reset need it" in out
    assert "TestClientErrorReportingIsShared" in out
    assert "migration with the indexes" in out


def test_dependabot_copy_leaves_the_next_entrys_comment_alone() -> None:
    text = (_REPO_ROOT / ".github" / "dependabot.yml").read_text("utf-8")
    wired = new_mobile_wiring._wire_dependabot(text, _SLUG)

    assert wired.count("# GitHub Actions versions") == text.count("# GitHub Actions versions")
    entry = wired[wired.index(f'directory: "/apps/{_SLUG}/mobile"') :]
    assert "# GitHub Actions" not in entry.split("  - package-ecosystem", 1)[0]


def test_the_backend_test_template_matches_the_apps_that_share_it() -> None:
    """MyJobHunter, MyLanguageTutor and MyRecipes carry the same test; MyBookkeeper's covers more of its own."""
    rel = Path("tests/test_mobile_auth.py")
    template = (_REPO_ROOT / "infra" / "templates" / "scaffold-mobile-backend" / rel).read_text("utf-8")
    for app in ("myjobhunter", "mylanguagetutor", "myrecipes"):
        assert template == (_REPO_ROOT / "apps" / app / "backend" / rel).read_text("utf-8"), app


def test_the_backend_template_matches_the_canonical_app() -> None:
    """The file is the same in every phone sign-in app; the template copies MyBookkeeper's."""
    rel = Path("app/api/mobile_auth.py")
    template = _REPO_ROOT / "infra" / "templates" / "scaffold-mobile-backend" / rel
    assert template.read_text("utf-8") == (_REPO_ROOT / "apps" / "mybookkeeper" / "backend" / rel).read_text("utf-8")


class TestTheThrowawayScaffoldCheck:
    """`_mobile-checks.yml` generates a phone app for a slug with no CI, Dependabot or backend entries (`scaffold-check`)."""

    _SLUG = "scaffold-check"

    def _bare_repo(self, tmp_path: Path) -> Path:
        shutil.copytree(_REPO_ROOT / "infra" / "templates", tmp_path / "infra" / "templates")
        for rel in _WIRED_FILES:
            (tmp_path / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(_REPO_ROOT / rel, tmp_path / rel)
        app_dir = tmp_path / "apps" / self._SLUG
        (app_dir / "frontend" / "src").mkdir(parents=True)
        (app_dir / "app.yaml").write_text(f"app_slug: {self._SLUG}\napp_display_name: Scaffold Check\n", "utf-8")
        (app_dir / "frontend" / "src" / "routes.tsx").write_text(
            'export const routes: RouteObject[] = [{ path: "/login" }, { path: "/register" }];\n', "utf-8"
        )
        return tmp_path

    def _repo_files(self, repo: Path) -> dict[Path, bytes]:
        return {p: p.read_bytes() for p in (repo / ".github").rglob("*") if p.is_file()}

    def test_the_ci_step_generates_it_without_wiring_and_edits_no_repo_file(self, tmp_path: Path) -> None:
        repo = self._bare_repo(tmp_path)
        before = self._repo_files(repo)

        scaffold_mobile(slug=self._SLUG, repo_root=repo, skip_render=True, skip_npm=True, skip_wiring=True)

        assert (repo / "apps" / self._SLUG / "mobile" / "app" / "register.tsx").is_file()
        assert self._repo_files(repo) == before
        assert not (repo / "apps" / self._SLUG / "backend").exists()

    def test_without_the_flag_a_real_app_with_no_rules_fails_instead_of_skipping_silently(self, tmp_path: Path) -> None:
        repo = self._bare_repo(tmp_path)
        before = self._repo_files(repo)

        with pytest.raises(ScaffoldError, match="no web rule"):
            scaffold_mobile(slug=self._SLUG, repo_root=repo, skip_render=True, skip_npm=True)

        assert self._repo_files(repo) == before
        assert not (repo / "apps" / self._SLUG / "mobile").exists()

    def test_the_workflow_runs_exactly_that(self) -> None:
        steps = yaml.safe_load((_REPO_ROOT / ".github" / "workflows" / "_mobile-checks.yml").read_text("utf-8"))["jobs"]["checks"]["steps"]
        [run] = [step["run"] for step in steps if step.get("name") == "Generate a throwaway app from the scaffold"]
        [command] = [line for line in run.splitlines() if "platform_shared.infra.new_mobile" in line]

        assert "--skip-wiring" in command
        assert '{ path: "/register" }' in run, "without /register the check would test the single-user shape instead of the template"

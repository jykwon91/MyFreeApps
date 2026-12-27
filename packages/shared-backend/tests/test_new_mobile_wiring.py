"""new_mobile wires a new phone app into CI, Dependabot and the backend, and drops sign-up for a single-user app."""
from __future__ import annotations

import importlib.util
import shutil
from pathlib import Path
from types import ModuleType

import pytest
import yaml

from platform_shared.infra import new_mobile_single_user, new_mobile_wiring, render
from platform_shared.infra.new_app import ScaffoldError
from platform_shared.infra.new_mobile import scaffold_mobile

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SLUG = "fakeapp"
_REAL_SLUG = "mypizzatracker"  # its real main.py and CI rule are the shapes the generator must handle
_SINGLE_USER_ROUTES = 'export const routes: RouteObject[] = [{ path: "/login" }, { path: "/orders" }];'
_OPEN_ROUTES = 'export const routes: RouteObject[] = [{ path: "/login" }, { path: "/register" }];'


def _build_repo(tmp_path: Path, routes: str) -> Path:
    shutil.copytree(_REPO_ROOT / "infra" / "templates", tmp_path / "infra" / "templates")
    for rel in (".github/workflows/ci.yml", ".github/scripts/ci_changes.py", ".github/dependabot.yml"):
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
    config.update(app_slug=_SLUG, app_display_name="Fake App")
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
        assert (backend / "tests" / "test_mobile_auth.py").is_file()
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

        assert new_mobile_wiring.wire_repo(single_user_repo, _SLUG, phone_sign_in=True, saved=saved) == []
        assert saved == {}

    @pytest.mark.parametrize(
        ("rel", "anchor"),
        [
            (".github/workflows/ci.yml", "  # The one required status check"),
            (".github/scripts/ci_changes.py", '    "mobile_foundation": ['),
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

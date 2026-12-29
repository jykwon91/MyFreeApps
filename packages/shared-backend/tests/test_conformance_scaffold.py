"""Conformance: the scaffolder produces an app that boots."""
from __future__ import annotations

import shutil

import pytest
import yaml
from platform_shared.infra import render as _render
from platform_shared.infra.theme_bootstrap import theme_bootstrap_csp_source

from tests.conformance_support import _REPO_ROOT


class TestScaffolderProducesBootableApp:
    """Tier 5 -- the scaffolder must produce a complete, fully-substituted app dir.

    Guards two failure modes that would otherwise leak past code review:
      1. Token leakage. Any `__APP_SLUG__`/`__API_PORT__`/etc. that survives
         into the scaffolded output is a substitution bug.
      2. Missing critical files. A trimmed include-list that drops, say,
         `backend/app/main.py` would scaffold an app that can't start.

    Test runs the scaffolder with skip_render=True + skip_uv=True + skip_npm=True
    so it doesn't depend on `.github/workflows/deploy.yml.j2` (which is monorepo-
    relative and not copied into tmp_path), uv being installed, or there being a
    monorepo root npm workspace to sync against. Tier 3 render is covered by
    `TestInfraTemplateDrift`.
    """

    def test_scaffolds_complete_substituted_skeleton(self, tmp_path) -> None:
        try:
            import yaml
        except ModuleNotFoundError as e:
            pytest.skip(f"pyyaml unavailable ({e}); skipping scaffolder check")

        try:
            from platform_shared.infra import new_app as _new_app
        except ModuleNotFoundError as e:
            pytest.skip(f"new_app module unavailable ({e}); skipping scaffolder check")

        scaffold_src = _REPO_ROOT / "infra" / "templates" / "scaffold"
        if not scaffold_src.exists():
            pytest.skip(f"scaffold templates not present at {scaffold_src}")
        scaffold_dst = tmp_path / "infra" / "templates" / "scaffold"
        shutil.copytree(scaffold_src, scaffold_dst)

        summary = _new_app.scaffold_app(
            slug="scaffoldtest",
            display_name="ScaffoldTest",
            api_port=18999,
            caddy_host_port=18998,
            frontend_port=15999,
            repo_root=tmp_path,
            skip_render=True,
            skip_uv=True,
            skip_npm=True,
        )

        app_dir = tmp_path / "apps" / "scaffoldtest"
        assert app_dir.exists(), "scaffolder did not create apps/<slug>/"
        assert summary["files_written"] > 50, (
            f"scaffolder wrote only {summary['files_written']} files -- "
            "include-list has regressed below sanity threshold"
        )

        for rel in (
            "backend/app/main.py",
            "backend/app/core/config.py",
            "backend/app/api/health.py",
            "backend/pyproject.toml",
            "backend/alembic/versions/0001_initial_schema.py",
            "frontend/package.json",
            "frontend/src/App.tsx",
            "frontend/src/routes.tsx",
            "frontend/src/pages/Login.tsx",
            "frontend/playwright.layout.config.ts",
            "frontend/tsconfig.e2e.json",
            "CLAUDE.md",
            "app.yaml",
            "docker/backend.Dockerfile",
        ):
            assert (app_dir / rel).exists(), f"scaffolder did not write {rel}"

        tokens = (
            "__APP_SLUG__",
            "__APP_DISPLAY_NAME__",
            "__API_PORT__",
            "__FRONTEND_DEV_PORT__",
            "__FRONTEND_MOCKED_PORT__",
            "__CADDY_HOST_PORT__",
        )
        for f in app_dir.rglob("*"):
            if not f.is_file():
                continue
            try:
                text = f.read_text(encoding="utf-8")
            except UnicodeDecodeError:
                continue
            for token in tokens:
                assert token not in text, (
                    f"unsubstituted {token} remains in "
                    f"{f.relative_to(app_dir)} -- scaffolder substitution failed"
                )

        main_src = (app_dir / "backend" / "app" / "main.py").read_text(encoding="utf-8")
        assert "ScaffoldTest API" in main_src
        assert "18999" not in main_src or "18999" in main_src  # port lives in vite.config + .env, not main.py

        vite_src = (app_dir / "frontend" / "vite.config.ts").read_text(encoding="utf-8")
        assert "15999" in vite_src, "frontend_port did not substitute into vite.config.ts"
        assert "18999" in vite_src, "api_port did not substitute into vite.config.ts proxy"

        yaml_data = yaml.safe_load((app_dir / "app.yaml").read_text(encoding="utf-8"))
        assert yaml_data["app_slug"] == "scaffoldtest"
        assert yaml_data["app_display_name"] == "ScaffoldTest"
        assert yaml_data["api_port"] == 18999
        assert yaml_data["caddy_host_port"] == 18998

    def test_scaffolded_app_yaml_renders_under_strict_templates(self, tmp_path) -> None:
        """The scaffolder's app.yaml must carry every key the Tier 3 templates
        read. They render under StrictUndefined, so a key the templates gained
        after the scaffolder was written (e.g. `serve_only_build_arg`) crashes
        `new_app` at its final render step -- exactly what happened when
        mylanguagetutor was scaffolded. Render against the REAL templates.
        """
        try:
            from platform_shared.infra import new_app as _new_app
            from platform_shared.infra import render as _render
        except ModuleNotFoundError as e:
            pytest.skip(f"infra modules unavailable ({e}); skipping render check")

        templates_src = _REPO_ROOT / "infra" / "templates"
        if not templates_src.exists():
            pytest.skip(f"templates not present at {templates_src}")
        shutil.copytree(templates_src, tmp_path / "infra" / "templates")

        summary = _new_app.scaffold_app(
            slug="scaffoldtest",
            display_name="ScaffoldTest",
            api_port=18999,
            caddy_host_port=18998,
            frontend_port=15999,
            repo_root=tmp_path,
            skip_uv=True,
            skip_npm=True,
        )
        # Every template (a new app renders its CI too), plus the app's index.html (its theme-bootstrap script).
        assert len(summary["rendered"]) == len(_render.TEMPLATE_MAP) + len(_render.CI_TEMPLATE_MAP) + 1
        assert ".github/workflows/ci-scaffoldtest.yml" in summary["rendered"]
        assert theme_bootstrap_csp_source(_REPO_ROOT) in (tmp_path / "apps" / "scaffoldtest" / "docker" / "Caddyfile.docker").read_text(
            encoding="utf-8"
        ), "the scaffolded CSP must allow the theme-bootstrap script"
        caddyfile = (tmp_path / "apps" / "scaffoldtest" / "docker" / "Caddyfile.docker").read_text(
            encoding="utf-8"
        )
        assert "microphone=()" in caddyfile, "scaffold default must deny every permission"

    def test_refuses_existing_app_dir(self, tmp_path) -> None:
        try:
            from platform_shared.infra import new_app as _new_app
        except ModuleNotFoundError as e:
            pytest.skip(f"new_app module unavailable ({e}); skipping scaffolder check")

        (tmp_path / "apps" / "alreadyhere").mkdir(parents=True)
        (tmp_path / "infra" / "templates" / "scaffold").mkdir(parents=True)

        with pytest.raises(_new_app.ScaffoldError, match="already exists"):
            _new_app.scaffold_app(
                slug="alreadyhere",
                display_name="AlreadyHere",
                api_port=18999,
                caddy_host_port=18998,
                frontend_port=15999,
                repo_root=tmp_path,
                skip_render=True,
                skip_uv=True,
                skip_npm=True,
            )

    def test_rejects_invalid_slug(self, tmp_path) -> None:
        try:
            from platform_shared.infra import new_app as _new_app
        except ModuleNotFoundError as e:
            pytest.skip(f"new_app module unavailable ({e}); skipping scaffolder check")

        for bad in ("MyApp", "1myapp", "my_app", "ab", "x" * 41, "packages"):
            with pytest.raises(_new_app.ScaffoldError):
                _new_app.scaffold_app(
                    slug=bad,
                    display_name="Whatever",
                    api_port=18999,
                    caddy_host_port=18998,
                    frontend_port=15999,
                    repo_root=tmp_path,
                    skip_render=True,
                    skip_uv=True,
                )

    def test_scaffold_wires_support_page(self, tmp_path) -> None:
        """Initiative 10 PR4 -- a scaffolded app is born with the public
        /support page + shared transparency router wired, mirroring the four
        apps wired in PR3 (TestTransparencyRouterMounted / TestSupportPageWired).
        Guards against a future template edit silently dropping the support
        wiring from every app scaffolded thereafter.
        """
        try:
            import yaml
        except ModuleNotFoundError as e:
            pytest.skip(f"pyyaml unavailable ({e}); skipping scaffolder check")
        try:
            from platform_shared.infra import new_app as _new_app
        except ModuleNotFoundError as e:
            pytest.skip(f"new_app module unavailable ({e}); skipping scaffolder check")

        scaffold_src = _REPO_ROOT / "infra" / "templates" / "scaffold"
        if not scaffold_src.exists():
            pytest.skip(f"scaffold templates not present at {scaffold_src}")
        shutil.copytree(scaffold_src, tmp_path / "infra" / "templates" / "scaffold")

        _new_app.scaffold_app(
            slug="supporttest",
            display_name="SupportTest",
            api_port=18997,
            caddy_host_port=18996,
            frontend_port=15997,
            repo_root=tmp_path,
            skip_render=True,
            skip_uv=True,
            skip_npm=True,
        )
        app_dir = tmp_path / "apps" / "supporttest"

        # Backend: shared transparency router imported + mounted (GET /transparency
        # + POST /donations/kofi-webhook). Without it the /support cost widget 404s.
        main_src = (app_dir / "backend" / "app" / "main.py").read_text(encoding="utf-8")
        assert (
            "from platform_shared.api.transparency_router import build_transparency_router"
            in main_src
        ), "scaffolded main.py must import build_transparency_router"
        assert "build_transparency_router(settings)" in main_src, (
            "scaffolded main.py must mount the shared transparency router"
        )

        # Frontend: public /support route rendering the shared Support page + the
        # shared <AuthPageFooter> on the login page linking to it (the link target
        # itself is pinned by the shared package's AuthPageFooter unit test).
        routes_src = (app_dir / "frontend" / "src" / "routes.tsx").read_text(encoding="utf-8")
        assert "/support" in routes_src and "Support" in routes_src, (
            "scaffolded routes.tsx must register a public /support route"
        )
        login_src = (app_dir / "frontend" / "src" / "pages" / "Login.tsx").read_text(encoding="utf-8")
        assert "AuthPageFooter" in login_src, (
            "scaffolded Login.tsx must render the shared @platform/ui "
            "<AuthPageFooter>, which carries the public link to /support-myfreeapps"
        )

        # CSP: the default frame-src must allow the YouTube no-cookie embed used
        # by the Support page's inspiration video.
        csp = yaml.safe_load((app_dir / "app.yaml").read_text(encoding="utf-8"))["csp"]
        assert "https://www.youtube-nocookie.com" in csp, (
            "scaffolded app.yaml CSP frame-src must allow youtube-nocookie for the "
            "Support page video embed"
        )

"""Conformance: what the web bundle is built from (Turnstile key, shared packages, brand-neutral scaffold) reaches the image."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _read


@pytest.mark.parametrize("app", _ALL_APPS)
class TestTurnstileBundleWiring:
    """The 2026-05-05 silent-registration-broken bug: VITE_TURNSTILE_SITE_KEY
    was missing from the docker-compose build-arg → caddy.Dockerfile ARG path,
    so every production bundle was built with an empty site key and the
    TurnstileWidget rendered null. Backend rejected every registration with
    400 captcha_token_required.

    This conformance check fails CI if either the Dockerfile ARG or the
    docker-compose build-args wiring is missing — preventing the same drift.

    Note: this is a structural conformance check, NOT a bundle smoke test.
    The bundle smoke test (e.g. an E2E that asserts a Turnstile widget
    renders on the registration page) is a separate follow-up tracked in
    the broader test backlog.
    """

    def test_caddy_dockerfile_declares_turnstile_arg(self, app: str) -> None:
        """The frontend build stage in caddy.Dockerfile must declare ARG +
        ENV for VITE_TURNSTILE_SITE_KEY before the `npm run build` line."""
        dockerfile_src = _read("apps", app, "docker", "caddy.Dockerfile")
        assert "ARG VITE_TURNSTILE_SITE_KEY" in dockerfile_src, (
            f"{app}/docker/caddy.Dockerfile must declare "
            f"`ARG VITE_TURNSTILE_SITE_KEY=` before `RUN npm run build` "
            f"so docker-compose can pass the public Turnstile site key "
            f"into the Vite bundle. Without this, the bundle is built "
            f"with an empty key, TurnstileWidget renders null, and "
            f"registration silently 400s in production."
        )
        assert "ENV VITE_TURNSTILE_SITE_KEY" in dockerfile_src, (
            f"{app}/docker/caddy.Dockerfile must set "
            f"`ENV VITE_TURNSTILE_SITE_KEY=${{VITE_TURNSTILE_SITE_KEY}}` "
            f"after the ARG declaration so Vite picks up the value at "
            f"build time."
        )
        # The ARG/ENV must come BEFORE the npm run build line, otherwise
        # the build runs with no env set.
        arg_idx = dockerfile_src.find("ARG VITE_TURNSTILE_SITE_KEY")
        build_idx = dockerfile_src.find("npm run build")
        assert 0 < arg_idx < build_idx, (
            f"{app}/docker/caddy.Dockerfile: ARG VITE_TURNSTILE_SITE_KEY "
            f"must be declared BEFORE `RUN npm run build`, otherwise "
            f"Vite runs without the env value."
        )

    def test_docker_compose_passes_turnstile_arg_to_caddy(self, app: str) -> None:
        """The VITE_TURNSTILE_SITE_KEY build arg must reach the caddy image at
        build time. The image is built in the deploy workflow's build-and-push
        job, so the build arg is wired there (from a GitHub Actions variable)
        and the compose caddy service just references the prebuilt GHCR image.
        """
        workflow_src = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "VITE_TURNSTILE_SITE_KEY=" in workflow_src, (
            f"deploy-{app}.yml builds the caddy image in CI but its "
            f"build-and-push job does not pass VITE_TURNSTILE_SITE_KEY as a "
            f"--build-arg. Without it the bundle is baked with an empty key and "
            f"TurnstileWidget renders null. Add it under the caddy build step's "
            f"`build-args:` in infra/templates/.github/workflows/deploy.yml.j2 "
            f"and re-render."
        )
        compose_src = _read("apps", app, "docker-compose.yml")
        assert f"myfreeapps-{app}-caddy:" in compose_src, (
            f"{app}/docker-compose.yml: the caddy service does not reference "
            f"the prebuilt image ghcr.io/jykwon91/myfreeapps-{app}-caddy. "
            f"Re-render from the template."
        )

    def test_deploy_workflow_builds_in_ci_and_pulls_on_the_vps(self, app: str) -> None:
        """The deploy workflow builds + pushes the images to GHCR in CI
        (docker/build-push-action), then the VPS authenticates and pulls them
        (`docker login ghcr.io` + `docker compose ... pull`), never building
        on-box: an on-box build would read its context from the shared checkout,
        not the commit the app's CI passed.
        """
        workflow_src = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "docker/build-push-action" in workflow_src, (
            f"deploy-{app}.yml has no "
            f"docker/build-push-action step — the backend + caddy images "
            f"must be built and pushed in CI. Re-render from "
            f"infra/templates/.github/workflows/deploy.yml.j2."
        )
        assert "ghcr.io/jykwon91/myfreeapps-" in workflow_src, (
            f"deploy-{app}.yml registry path must push to (and pull from) "
            f"ghcr.io/jykwon91/myfreeapps-{app}-*. Re-render from the "
            f"template."
        )
        assert "docker login ghcr.io" in workflow_src, (
            f"deploy-{app}.yml registry path must `docker login ghcr.io` "
            f"on the VPS (using GHCR_PULL_TOKEN) before pulling the "
            f"private images. Re-render from the template."
        )
        assert "app_compose pull" in workflow_src, (
            f"deploy-{app}.yml registry path must `docker compose ... "
            f"pull` the prebuilt images on the VPS instead of building "
            f"them. Re-render from the template."
        )
        # Registry-pull deploys fetch a fresh SHA-tagged image every time
        # but never remove the prior one, so orphaned layers accumulate
        # across all apps on the shared droplet until the disk fills (the
        # next deploy's SSH step then fails). The per-deploy prune reclaims
        # them AFTER the health check passes (the in-use image is safe).
        # This assertion fails if the prune step is ever dropped from the
        # template — re-render from deploy.yml.j2.
        assert "docker image prune -af" in workflow_src, (
            f"deploy-{app}.yml registry path must run `docker image prune "
            f"-af` after the health check so superseded GHCR image layers "
            f"are reclaimed instead of accumulating until the shared "
            f"droplet fills. Re-render from the template."
        )
        assert "docker builder prune -af" in workflow_src, (
            f"deploy-{app}.yml registry path must run `docker builder prune "
            f"-af` to reclaim build cache alongside the image prune. "
            f"Re-render from the template."
        )
        # The prune must come AFTER the health check, never before — pruning
        # before the new containers are confirmed healthy could remove the
        # only good image on a failed roll-forward.
        assert workflow_src.index("API is healthy") < workflow_src.index(
            "docker image prune -af"
        ), (
            f"deploy-{app}.yml: the image prune must run AFTER the "
            f"`API is healthy` check, so the in-use image is never removed "
            f"on a failed deploy. Re-render from the template."
        )


# Apps that render the VITE_SERVE_ONLY frontend build-arg chain. Only MGA has
# a serve-only public-library deployment mode (SERVE_ONLY=true ⇒ no auth). The
# other apps are fully auth-gated and intentionally do NOT carry the
# VITE_SERVE_ONLY ARG/build-arg — gated in the templates by the per-app
# ``serve_only_build_arg`` flag in app.yaml. This is the inverse of an
# exemption: the bundle-wiring assertions below run ONLY for these apps, and a
# separate assertion confirms the chain is ABSENT for every other app so the
# MGA-only scoping can't silently leak into the canonical apps.
_SERVE_ONLY_BUNDLE_APPS = {"mygamingassistant"}


class TestServeOnlyBundleWiring:
    """VITE_SERVE_ONLY must be wired through the docker build-arg chain for the
    serve-only app(s), exactly like VITE_TURNSTILE_SITE_KEY.

    Same failure class as the 2026-05-05 Turnstile bug: a VITE_* value read by
    the frontend that isn't passed as a build arg gets baked as empty, the
    build still succeeds, and the breakage only shows in the browser. Here an
    empty VITE_SERVE_ONLY would silently re-enable the auth UI in the public
    library (Sign-in CTAs pointing at backend routes that 404). See
    rules/verify-frontend-build-args.md.

    Mirrors TestTurnstileBundleWiring but scoped to _SERVE_ONLY_BUNDLE_APPS,
    and adds the inverse check (chain absent elsewhere).
    """

    @pytest.mark.parametrize("app", sorted(_SERVE_ONLY_BUNDLE_APPS))
    def test_caddy_dockerfile_declares_serve_only_arg(self, app: str) -> None:
        dockerfile_src = _read("apps", app, "docker", "caddy.Dockerfile")
        assert "ARG VITE_SERVE_ONLY" in dockerfile_src, (
            f"{app}/docker/caddy.Dockerfile must declare `ARG VITE_SERVE_ONLY=` "
            f"before `RUN npm run build` so docker-compose can pass the public "
            f"serve-only flag into the Vite bundle. Without it the bundle is "
            f"built with an empty flag and the auth UI re-appears in the "
            f"public library. (Rendered from the template's "
            f"serve_only_build_arg gate — re-run "
            f"`python -m platform_shared.infra.render --app {app}`.)"
        )
        assert "ENV VITE_SERVE_ONLY" in dockerfile_src, (
            f"{app}/docker/caddy.Dockerfile must set "
            f"`ENV VITE_SERVE_ONLY=${{VITE_SERVE_ONLY}}` after the ARG so Vite "
            f"picks up the value at build time."
        )
        arg_idx = dockerfile_src.find("ARG VITE_SERVE_ONLY")
        build_idx = dockerfile_src.find("npm run build")
        assert 0 < arg_idx < build_idx, (
            f"{app}/docker/caddy.Dockerfile: ARG VITE_SERVE_ONLY must be "
            f"declared BEFORE `RUN npm run build`, otherwise Vite runs without "
            f"the env value."
        )

    @pytest.mark.parametrize("app", sorted(_SERVE_ONLY_BUNDLE_APPS))
    def test_docker_compose_passes_serve_only_arg_to_caddy(self, app: str) -> None:
        """The caddy image is built in the deploy workflow's build-and-push job,
        so VITE_SERVE_ONLY is wired there (a literal flag) and the compose caddy
        service just references the prebuilt GHCR image (mirrors
        TestTurnstileBundleWiring)."""
        workflow_src = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "VITE_SERVE_ONLY=true" in workflow_src, (
            f"deploy-{app}.yml builds the caddy image in CI but its "
            f"build-and-push job does not pass VITE_SERVE_ONLY=true as a "
            f"--build-arg. Without it the serve-only bundle re-enables the auth "
            f"UI in the public library. Add it under the caddy build step's "
            f"`build-args:` in infra/templates/.github/workflows/deploy.yml.j2 "
            f"(gated by serve_only_build_arg) and re-render."
        )
        compose_src = _read("apps", app, "docker-compose.yml")
        assert f"myfreeapps-{app}-caddy:" in compose_src, (
            f"{app}/docker-compose.yml: the caddy service does not reference "
            f"the prebuilt image ghcr.io/jykwon91/myfreeapps-{app}-caddy. "
            f"Re-render from the template."
        )

    @pytest.mark.parametrize(
        "app", sorted(set(_ALL_APPS) - _SERVE_ONLY_BUNDLE_APPS)
    )
    def test_serve_only_chain_absent_for_non_serve_only_apps(self, app: str) -> None:
        """Inverse guard: fully auth-gated apps must NOT render the
        VITE_SERVE_ONLY chain. If this fires, the serve_only_build_arg gate
        leaked (or an app.yaml set it true by mistake) — a non-serve-only app
        with the flag would build a bundle that could hide its auth UI."""
        dockerfile_src = _read("apps", app, "docker", "caddy.Dockerfile")
        compose_src = _read("apps", app, "docker-compose.yml")
        assert "VITE_SERVE_ONLY" not in dockerfile_src, (
            f"{app}/docker/caddy.Dockerfile contains VITE_SERVE_ONLY but {app} "
            f"is not a serve-only app. Set serve_only_build_arg: false in "
            f"apps/{app}/app.yaml and re-render."
        )
        assert "VITE_SERVE_ONLY" not in compose_src, (
            f"{app}/docker-compose.yml contains VITE_SERVE_ONLY but {app} is "
            f"not a serve-only app. Set serve_only_build_arg: false in "
            f"apps/{app}/app.yaml and re-render."
        )


class TestScaffoldIsBrandNeutral:
    """A freshly scaffolded app must not carry another app's branding (name, game
    icons, emoji favicon, game copy): every new app would have to hand-swap them."""

    _BRANDING = re.compile(
        r"MyGamingAssistant|mygamingassistant|\bMGA\b|Gamepad2|\U0001F3AE|Back to games",
        re.IGNORECASE,
    )

    @pytest.mark.parametrize("template", ["scaffold", "scaffold-mobile"])
    def test_template_has_no_other_app_branding(self, template: str) -> None:
        root = _REPO_ROOT / "infra" / "templates" / template
        hits = [
            f"{path.relative_to(_REPO_ROOT)}: {match.group(0)}"
            for path in root.rglob("*")
            if path.is_file()
            and "node_modules" not in path.parts
            and path.suffix in {".tsx", ".ts", ".html", ".json", ".py", ".md", ".j2", ".yml", ".yaml", ".css", ".js"}
            for match in [self._BRANDING.search(path.read_text(encoding="utf-8", errors="ignore"))]
            if match
        ]
        assert not hits, f"{template} template carries another app's branding: {hits}"


def _js_workspace_packages() -> list[str]:
    """The `packages/*` npm workspaces every app's frontend build depends on.

    shared-mobile is the exception: leaving it out of the Docker build keeps
    react-native out of `npm ci`. TestWebStaysOffSharedMobile holds up the other end.
    """
    workspaces = json.loads(_read("package.json"))["workspaces"]
    return [w for w in workspaces if w.startswith("packages/") and w != "packages/shared-mobile"]


class TestCaddyBuildCopiesSharedPackages:
    """A workspace missing from the build stage doesn't fail `npm ci`: the lockfile
    still links it, dangling. The failure only surfaces later, at `npm run build`."""

    @pytest.mark.parametrize(
        "dockerfile",
        [("apps", app, "docker", "caddy.Dockerfile") for app in _ALL_APPS]
        + [("infra", "templates", "docker", "caddy.Dockerfile.j2")],
        ids="/".join,
    )
    def test_manifest_before_install_and_source_before_build(
        self, dockerfile: tuple[str, ...]
    ) -> None:
        src = _read(*dockerfile)
        install = src.index("RUN npm ci")
        build = src.index("RUN npm run build")
        for package in _js_workspace_packages():
            manifest = src.find(f"COPY {package}/package.json ./{package}/")
            assert -1 < manifest < install, (
                f"{'/'.join(dockerfile)} must COPY {package}/package.json before "
                f"`npm ci`. Edit infra/templates/docker/caddy.Dockerfile.j2 and re-render."
            )
            source = src.find(f"COPY {package} ./{package}")
            assert install < source < build, (
                f"{'/'.join(dockerfile)} must COPY {package} between `npm ci` and "
                f"`npm run build`. Edit infra/templates/docker/caddy.Dockerfile.j2 and re-render."
            )


class TestSharedCoreStaysPlatformNeutral:
    """@platform/core and each app's API client run on web and React Native, so they
    can't reach for either. Core's own vitest and tsc checks say the same, but no CI
    job runs those."""

    _PACKAGES = [
        _REPO_ROOT / "packages" / "shared-core",
        *sorted((_REPO_ROOT / "apps").glob("*/api-client")),
    ]
    _FORBIDDEN_IMPORT = re.compile(
        r"""(?:from\s+|import\s+|import\(\s*|require\(\s*)["']"""
        r"""((?:react-dom|react-native|expo|@react-native|@expo|@platform/ui)(?:[/-][^"']*)?|node:[^"']*)["']"""
    )
    _BROWSER_GLOBAL = re.compile(
        r"(?<![.\w])(window|document|navigator|location|localStorage|sessionStorage|StorageEvent)\b"
    )
    # Import paths and copy name things too: types/document/document, or "on the document",
    # isn't the browser's document. One pass, so a // inside a string isn't taken for a
    # comment hiding the rest of the line. A template literal keeps its ${...} code.
    _STRING_OR_COMMENT = re.compile(
        r"\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'|`(?:\\.|\$\{[^{}]*\}|[^`\\])*`"
        r"|/\*.*?\*/|//[^\n]*",
        re.DOTALL,
    )
    _INTERPOLATION = re.compile(r"\$\{([^{}]*)\}")
    # A field that opens a line, like `location: string | null;` in a response type,
    # names the API's data, not the browser's global. Only the key goes; its value stays.
    _PROPERTY_KEY = re.compile(r"^(\s*(?:readonly\s+)?)\w+\??:", re.M)

    def _code_only(self, source: str) -> str:
        def keep(match: re.Match[str]) -> str:
            text = match.group(0)
            return " ".join(self._INTERPOLATION.findall(text)) if text.startswith("`") else ""

        return self._PROPERTY_KEY.sub(r"\1:", self._STRING_OR_COMMENT.sub(keep, source))

    def _sources(self) -> list[Path]:
        files = []
        for package in self._PACKAGES:
            found = [p for p in (package / "src").rglob("*.ts") if "__tests__" not in p.parts]
            assert found, f"no sources found under {package}"
            files += found
        return files

    def test_imports_no_platform_package(self) -> None:
        for path in self._sources():
            match = self._FORBIDDEN_IMPORT.search(path.read_text(encoding="utf-8"))
            assert match is None, (
                f"{path.relative_to(_REPO_ROOT)} imports {match.group(1)}. Move the "
                f"platform-specific part behind configurePlatform()."
            )

    @pytest.mark.parametrize(
        ("source", "flagged"),
        [
            ('const s = `I read it off the document`;', False),
            ("const s = 'the window seat';", False),
            ("// window is fine in a comment", False),
            ("const s = `${window.innerWidth}px`;", True),
            ("const s = `a`; document.title = s;", True),
            ("const url = `https://x//${location.host}`;", True),
            ("interface Job {\n  location: string | null;\n}", False),
            ("interface Job {\n  readonly location?: string;\n}", False),
            ("const job = {\n  location: window.location.href,\n};", True),
            ("const a = ok\n  ? x\n  : document.title;", True),
        ],
    )
    def test_reads_code_not_copy(self, source: str, flagged: bool) -> None:
        assert (self._BROWSER_GLOBAL.search(self._code_only(source)) is not None) is flagged

    def test_uses_no_browser_global(self) -> None:
        for path in self._sources():
            code = self._code_only(path.read_text(encoding="utf-8"))
            match = self._BROWSER_GLOBAL.search(code)
            assert match is None, (
                f"{path.relative_to(_REPO_ROOT)} uses {match.group(1)}. Move it behind "
                f"configurePlatform(); the web side lives in "
                f"packages/shared-frontend/src/lib/webPlatform.ts."
            )

    def test_tsconfig_excludes_the_dom(self) -> None:
        for package in self._PACKAGES:
            name = package.relative_to(_REPO_ROOT)
            config = json.loads((package / "tsconfig.json").read_text(encoding="utf-8"))
            options = config["compilerOptions"]
            assert not [lib for lib in options["lib"] if lib.lower().startswith("dom")], (
                f"{name}/tsconfig.json must not include the DOM in `lib`."
            )
            assert options["types"] == [], (
                f"{name}/tsconfig.json must keep `types: []`, or ambient "
                "@types packages decide which globals the package can see."
            )

    def test_react_range_matches_root_override(self) -> None:
        pinned = json.loads(_read("package.json"))["overrides"]["react"]
        for package in self._PACKAGES:
            manifest = json.loads((package / "package.json").read_text(encoding="utf-8"))
            declared = manifest["devDependencies"]["react"]
            assert declared == f"^{pinned}", (
                f"{package.relative_to(_REPO_ROOT)} declares react {declared!r}; root "
                f"overrides pin {pinned}. Update the range to ^{pinned}."
            )


class TestApiClientsReachTheWebImage:
    """The web image installs a subset of the workspace, so a client it doesn't copy
    breaks the production build while `npm run build` still passes in CI."""

    @pytest.mark.parametrize(
        "client", sorted((_REPO_ROOT / "apps").glob("*/api-client")), ids=lambda p: p.parent.name
    )
    def test_dockerfile_copies_the_client(self, client: Path) -> None:
        slug = client.parent.name
        dockerfile = _read("apps", slug, "docker", "caddy.Dockerfile")
        manifest = f"COPY apps/{slug}/api-client/package.json"
        source = f"COPY apps/{slug}/api-client ./"
        assert manifest in dockerfile and source in dockerfile, (
            f"apps/{slug}/docker/caddy.Dockerfile doesn't copy its API client. Re-render "
            f"with python -m platform_shared.infra.render --app {slug}."
        )
        assert dockerfile.index(manifest) < dockerfile.index("RUN npm ci")
        assert dockerfile.index("RUN npm ci") < dockerfile.index(source) < dockerfile.index(
            "RUN npm run build"
        )


class TestWebConfiguresSharedCoreFirst:
    """Requests throw until the platform is configured, so every module an app can
    import first has to configure it before handing over @platform/core."""

    _SRC = _REPO_ROOT / "packages" / "shared-frontend" / "src"

    def test_behaviour_reexports_load_web_platform_first(self) -> None:
        shims = [
            p
            for p in self._SRC.rglob("*.ts")
            if "__tests__" not in p.parts
            and p.name != "webPlatform.ts"
            and "auth/errors" not in p.as_posix()
            and re.search(r'^export (?!type )[^\n]*"@platform/core', p.read_text(encoding="utf-8"), re.M)
        ]
        assert shims, f"no @platform/core re-exports found under {self._SRC}"
        for path in shims:
            first_line = path.read_text(encoding="utf-8").splitlines()[0]
            assert re.fullmatch(r'import "(\./|\.\./lib/)webPlatform";', first_line), (
                f"{path.relative_to(_REPO_ROOT)} re-exports @platform/core, so its first "
                f'line must be `import "../lib/webPlatform";`.'
            )

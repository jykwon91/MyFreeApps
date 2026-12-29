"""Conformance: the Caddy edge, static-asset, link-preview and stale-chunk behaviour every web app inherits."""
from __future__ import annotations

import ast
import re

import pytest

from tests.conformance_support import _ALL_APPS, _CADDY_MAX_SIZE, _CADDY_UNIT_BYTES, _REPO_ROOT, _read


# Multipart framing (boundaries + part headers) allowed on top of a file limit.
_MULTIPART_OVERHEAD_BYTES = 1024 * 1024
# Apps whose edge body cap must track a single app-level upload limit:
# app -> (config file under backend/app/core, Settings field holding the limit in bytes).
_BODY_LIMITED_APPS = {"myrecipes": ("config.py", "max_photo_upload_bytes")}


class TestInfraTemplateDrift:
    """Tier 3 — rendered infra files must match the templates byte-for-byte.

    Source of truth is `infra/templates/*.j2` + `apps/<slug>/app.yaml`. The
    files checked in under `apps/<slug>/docker/`, `apps/<slug>/docker-compose.yml`,
    and `.github/workflows/deploy-<slug>.yml` are GENERATED output. If this test
    fails, re-run:

        python -m platform_shared.infra.render --all

    and commit the result. Editing the rendered files directly is a bug —
    the template owns the shape.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_no_drift(self, app: str) -> None:
        try:
            from platform_shared.infra.render import _repo_root, diff_app
        except ModuleNotFoundError as e:
            import pytest as _pytest
            _pytest.skip(f"infra render module unavailable ({e}); skipping drift check")

        repo_root = _repo_root()
        diffs = diff_app(repo_root, app)
        assert not diffs, (
            f"Rendered infra files for app '{app}' diverge from checked-in copies. "
            f"Re-run `python -m platform_shared.infra.render --app {app}` and commit. "
            f"Diffs:\n\n" + "\n\n".join(diffs)
        )


class TestEdgeHardeningDirectives:
    """Traffic-resilience hardening must be present in every app's edge.

    These are the platform's first line against a traffic spike / DoS, living
    in the shared Caddy template + each app's backend.Dockerfile. The drift
    test alone wouldn't catch their removal (every rendered file would lose
    the directive together and still match the template), so assert the
    directives explicitly.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_caddy_has_body_size_cap(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        assert "request_body {" in caddy and _CADDY_MAX_SIZE.search(caddy), (
            f"{app} docker Caddyfile is missing the request-body size cap — a "
            f"large-body flood would buffer into the worker's memory (OOM). "
            f"Restore it in infra/templates/Caddyfile.docker.j2 and re-render."
        )

    @pytest.mark.parametrize("app", sorted(_BODY_LIMITED_APPS))
    def test_caddy_body_cap_tracks_app_upload_limit(self, app: str) -> None:
        config_file, field = _BODY_LIMITED_APPS[app]
        tree = ast.parse(_read("apps", app, "backend", "app", "core", config_file))
        limit = next(
            eval(compile(ast.Expression(node.value), config_file, "eval"))  # noqa: S307 - literal int arithmetic
            for node in ast.walk(tree)
            if isinstance(node, ast.AnnAssign)
            and isinstance(node.target, ast.Name)
            and node.target.id == field
            and node.value is not None
        )
        match = _CADDY_MAX_SIZE.search(_read("apps", app, "docker", "Caddyfile.docker"))
        assert match, f"{app} docker Caddyfile has no request_body max_size"
        cap = int(match.group(1)) * _CADDY_UNIT_BYTES[match.group(2)]
        assert limit <= cap <= limit + _MULTIPART_OVERHEAD_BYTES, (
            f"{app} Caddy request_body max_size is {cap} bytes but {field} is {limit}: the proxy "
            f"must accept a max-size upload plus multipart overhead (<= {_MULTIPART_OVERHEAD_BYTES} "
            f"bytes) and no more. Set `request_body_max_size` in apps/{app}/app.yaml and re-render."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_caddy_has_slowloris_timeouts(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        assert all(d in caddy for d in ("read_header", "read_body", "idle")), (
            f"{app} docker Caddyfile is missing the Slowloris timeouts "
            f"(read_header/read_body/idle). Restore them in the template and re-render."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_caddy_overwrites_forwarded_for(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        assert "header_up X-Forwarded-For {client_ip}" in caddy, (
            f"{app} docker Caddyfile must overwrite X-Forwarded-For with Caddy's "
            f"trusted {{client_ip}} on the API reverse_proxy — otherwise the app "
            f"trusts an attacker-set first hop, defeating per-IP rate limits. "
            f"Restore it in the template and re-render."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_uvicorn_sheds_load(self, app: str) -> None:
        dockerfile = _read("apps", app, "docker", "backend.Dockerfile")
        assert "--limit-concurrency" in dockerfile, (
            f"{app} backend.Dockerfile uvicorn CMD must set --limit-concurrency "
            f"so a request flood sheds load with 503 instead of queueing "
            f"unboundedly into OOM."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_caddy_compresses_responses(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        assert "encode zstd gzip" in caddy, (
            f"{app} docker Caddyfile is missing 'encode zstd gzip' — large JSON "
            f"responses (e.g. AH prices at ~300 KB) are served uncompressed. "
            f"Restore it in infra/templates/Caddyfile.docker.j2 and re-render."
        )


def _caddy_block(caddyfile: str, opener: str) -> str:
    """Return the body of the brace-delimited block that starts at ``opener``
    (e.g. ``"handle /assets/* {"``), or ``""`` when the block is absent."""
    start = caddyfile.find(opener)
    if start == -1:
        return ""
    depth = 0
    for i in range(start + len(opener) - 1, len(caddyfile)):
        if caddyfile[i] == "{":
            depth += 1
        elif caddyfile[i] == "}":
            depth -= 1
            if depth == 0:
                return caddyfile[start + len(opener) : i]
    raise AssertionError(f"unbalanced braces after {opener!r}")


def _strip_caddy_comments(block: str) -> str:
    return "\n".join(line.split("#", 1)[0] for line in block.splitlines())


@pytest.mark.parametrize("app", _ALL_APPS)
class TestStaleAssetHandling:
    """Missing build assets must 404 — never fall back to the SPA index.html.

    Regression: a tab opened before a deploy lazy-loaded a chunk the deploy had
    removed (`/assets/WowProfessionsPage-BY91k5ug.js`). The SPA fallback's
    `try_files {path} /index.html` answered it with `200 text/html`, and the
    page died on React Router's "error loading dynamically imported module".
    The drift test can't catch a regression here (every rendered file would
    change together), so assert the shape explicitly.
    """

    def test_assets_have_their_own_handle_without_spa_fallback(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        assets = _strip_caddy_comments(_caddy_block(caddy, "handle /assets/* {"))
        assert assets, (
            f"{app} docker Caddyfile has no `handle /assets/* {{ ... }}` block — "
            f"missing hashed assets would fall through to the SPA index.html "
            f"(200 text/html for a JS module). Restore it in "
            f"infra/templates/Caddyfile.docker.j2 and re-render."
        )
        assert "try_files" not in assets and "index.html" not in assets, (
            f"{app}: the /assets/* handle must not fall back to index.html — a "
            f"missing chunk has to be a real 404."
        )
        assert "file_server" in assets, f"{app}: the /assets/* handle must serve files."

    def test_missing_assets_are_not_cached(self, app: str) -> None:
        assets = _strip_caddy_comments(
            _caddy_block(_read("apps", app, "docker", "Caddyfile.docker"), "handle /assets/* {")
        )
        assert "@missing_asset not file" in assets, (
            f"{app}: the /assets/* handle must match missing files (`@missing_asset not file`)."
        )
        assert 'header @missing_asset Cache-Control "no-store"' in assets, (
            f"{app}: a missing-asset 404 must be `no-store` so no cache pins the miss."
        )

    def test_existing_assets_are_immutable(self, app: str) -> None:
        assets = _strip_caddy_comments(
            _caddy_block(_read("apps", app, "docker", "Caddyfile.docker"), "handle /assets/* {")
        )
        assert "@existing_asset file" in assets and (
            'header @existing_asset Cache-Control "public, max-age=31536000, immutable"' in assets
        ), (
            f"{app}: existing hashed assets under /assets/ must be served "
            f"`immutable` (and only existing ones — never a 404)."
        )

    def test_spa_fallback_is_never_cacheable(self, app: str) -> None:
        caddy = _strip_caddy_comments(_read("apps", app, "docker", "Caddyfile.docker"))
        assert "@spa_route not file" in caddy and (
            'header @spa_route Cache-Control "no-cache, no-store, must-revalidate"' in caddy
        ), (
            f"{app}: deep links answered with index.html must be no-store, like `/` — "
            f"otherwise browsers may heuristically cache an entry point that "
            f"references a previous build's chunks."
        )
        assert "try_files {path} {path}/index.html /index.html" in caddy, (
            f"{app}: client-side routes must still fall back to index.html."
        )


_LINK_PREVIEW_FALLBACK = "try_files {path} {path}/index.html /index.html"


@pytest.mark.parametrize("app", _ALL_APPS)
class TestLinkPreviewRouteFiles:
    """Per-route `dist/<route>/index.html` files (packages/shared-frontend
    `linkPreviewPlugin`) must be served at `/<route>`, never cached.

    Regression: Discord showed no card for
    https://mygamingassistant.myfreeapps.org/wow-forever — unfurlers don't run
    JavaScript, and every route got the one root index.html. `{path}` (no
    trailing slash) only matches files, so a route directory is never handed to
    file_server, which would redirect `/wow-forever` → `/wow-forever/`.
    """

    def test_route_directory_index_is_tried_before_the_spa_entry(self, app: str) -> None:
        caddy = _strip_caddy_comments(_read("apps", app, "docker", "Caddyfile.docker"))
        assert _LINK_PREVIEW_FALLBACK in caddy, (
            f"{app}: the SPA fallback must be `{_LINK_PREVIEW_FALLBACK}` so a "
            f"listed route's own HTML (with its link-preview tags) is served. "
            f"Fix infra/templates/Caddyfile.docker.j2 and re-render."
        )
        assert not re.search(r"try_files[^\n]*\{path\}/(\s|$)", caddy), (
            f"{app}: never try `{{path}}/` — file_server would redirect to add the "
            f"slash, and the canonical og:url has none."
        )

    def test_route_html_is_never_cached(self, app: str) -> None:
        caddy = _strip_caddy_comments(_read("apps", app, "docker", "Caddyfile.docker"))
        matcher = next(
            (line.split() for line in caddy.splitlines() if line.strip().startswith("@no_cache_html path ")),
            None,
        )
        assert matcher is not None, f"{app}: the docker Caddyfile has no `@no_cache_html path` matcher."
        assert "*/" in matcher and "*/index.html" in matcher, (
            f"{app}: `@no_cache_html` must cover per-route HTML (`*/` and "
            f"`*/index.html`) — a cached route page would pin a previous build's chunks."
        )


class TestMgaLinkPreviewConfigured:
    """MGA's vite build runs the link-preview plugin and lists /wow-forever."""

    def test_vite_config_runs_the_plugin(self) -> None:
        vite = _read("apps", "mygamingassistant", "frontend", "vite.config.ts")
        assert "linkPreviewPlugin(MGA_LINK_PREVIEW)" in vite, (
            "apps/mygamingassistant/frontend/vite.config.ts must add "
            "`linkPreviewPlugin(MGA_LINK_PREVIEW)` to its plugins."
        )

    def test_config_lists_the_wow_forever_landing_page(self) -> None:
        config = _read("apps", "mygamingassistant", "frontend", "src", "constants", "linkPreview.ts")
        registry = _read("apps", "mygamingassistant", "api-client", "src", "constants", "companionGames.ts")
        assert "path: wowForever.landingPath" in config and "...wowFeatureRoutes" in config, (
            "MGA_LINK_PREVIEW must list the WoW Forever landing page and every "
            "registry feature page."
        )
        assert 'landingPath: "/wow-forever"' in registry, (
            "The WoW Forever registry entry's landingPath must be /wow-forever."
        )

    def test_preview_images_exist_and_stay_small(self) -> None:
        config = _read("apps", "mygamingassistant", "frontend", "src", "constants", "linkPreview.ts")
        images = set(re.findall(r'"(/link-preview/[a-z0-9-]+\.png)"', config))
        assert images, "MGA_LINK_PREVIEW names no /link-preview/*.png images."
        public = _REPO_ROOT / "apps" / "mygamingassistant" / "frontend" / "public"
        for image in images:
            path = public / image.lstrip("/")
            assert path.is_file(), f"{image} is missing — run backend `py -m scripts.link_preview_images`."
            assert path.stat().st_size < 300_000, f"{image} is over 300 KB; unfurlers may drop it."


# Data-router apps wrap their route table in the shared errorElement; MBK uses
# <BrowserRouter>/<Routes> (no errorElement support), so its class error
# boundaries render the shared NewVersionPrompt for chunk errors instead.
_MBK_ERROR_BOUNDARIES = (
    ("frontend", "src", "shared", "components", "ErrorBoundary.tsx"),
    ("frontend", "src", "shared", "components", "PageErrorBoundary.tsx"),
)


class TestStaleChunkRecoveryWired:
    """Every app frontend (and the scaffolder's template) must recover from a
    failed lazy-chunk load after a deploy instead of showing a raw error page.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_main_installs_stale_chunk_recovery(self, app: str) -> None:
        main = _read("apps", app, "frontend", "src", "main.tsx")
        assert "installStaleChunkRecovery()" in main, (
            f"apps/{app}/frontend/src/main.tsx must call "
            f"`installStaleChunkRecovery()` from @platform/ui so a stale tab "
            f"reloads onto a new deploy when a lazy chunk fails."
        )

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a != "mybookkeeper"])
    def test_data_router_uses_shared_error_element(self, app: str) -> None:
        app_tsx = _read("apps", app, "frontend", "src", "App.tsx")
        assert "createBrowserRouter(withRouteErrorBoundary(routes))" in app_tsx, (
            f"apps/{app}/frontend/src/App.tsx must build the router with "
            f"`withRouteErrorBoundary(routes)` — without an errorElement React "
            f"Router renders its default developer error screen."
        )

    @pytest.mark.parametrize("parts", _MBK_ERROR_BOUNDARIES)
    def test_mbk_boundaries_handle_chunk_errors(self, parts: tuple[str, ...]) -> None:
        src = _read("apps", "mybookkeeper", *parts)
        assert "isChunkLoadError(" in src and "<NewVersionPrompt" in src, (
            f"apps/mybookkeeper/{'/'.join(parts)} must render the shared "
            f"NewVersionPrompt for chunk-load errors."
        )

    def test_scaffold_template_wires_recovery(self) -> None:
        scaffold = ("infra", "templates", "scaffold", "frontend", "src")
        assert "installStaleChunkRecovery()" in _read(*scaffold, "main.tsx")
        assert "createBrowserRouter(withRouteErrorBoundary(routes))" in _read(*scaffold, "App.tsx")


# Apps whose web store uses the shared baseApi but does not yet activate its
# focus/reconnect listeners. mygamingassistant is owned by another session; remove
# it here once its main.tsx calls setupListeners(store.dispatch).
_FOCUS_LISTENERS_PENDING = {"mygamingassistant"}


class TestWebRefetchListenersActivated:
    """baseApi sets refetchOnFocus/refetchOnReconnect, which are inert until
    setupListeners() runs. Without it a web tab never refreshes after regaining
    focus, so changes made on the phone or by background workers stay invisible.
    """

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _FOCUS_LISTENERS_PENDING])
    def test_main_activates_listeners(self, app: str) -> None:
        main = _read("apps", app, "frontend", "src", "main.tsx")
        assert "setupListeners(store.dispatch)" in main, (
            f"apps/{app}/frontend/src/main.tsx must call "
            f"`setupListeners(store.dispatch)` (from @reduxjs/toolkit/query) so "
            f"baseApi's refetchOnFocus / refetchOnReconnect take effect."
        )

    def test_scaffold_template_activates_listeners(self) -> None:
        scaffold = ("infra", "templates", "scaffold", "frontend", "src")
        assert "setupListeners(store.dispatch)" in _read(*scaffold, "main.tsx")

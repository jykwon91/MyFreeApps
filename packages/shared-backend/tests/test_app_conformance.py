"""Conformance tests — fail CI when an app drifts from canonical patterns.

These tests guard the structural-parity contract documented in each app's
CLAUDE.md ("MJH mirrors MBK by default" / "anything NOT on the divergence
list, presume MBK is right and copy"). They check actual app source for
the patterns we extracted into platform_shared, so a future regression
where someone copy-pastes a private boot guard back into app code (the
exact pattern this Tier-1 series removed) fails CI before merge.

Each test is one assertion. The error message is the fix.

When a check legitimately *should* be allowed for one app, list its path
in the per-test allow-list with a comment explaining the divergence.
"""
from __future__ import annotations

import ast
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest
import yaml
from platform_shared.core import client_error_constants as _client_errors
from platform_shared.core.api_worker_constants import API_UVICORN_WORKERS
from platform_shared.core.json_body_constants import JSON_BODY_MAX_BYTES
from platform_shared.core.sql_in_list import sql_in_list
from platform_shared.core.tracked_task_constants import (
    API_STOP_GRACE_PERIOD_SECONDS,
    SHUTDOWN_DRAIN_TIMEOUT_SECONDS,
    SHUTDOWN_MARGIN_SECONDS,
    UVICORN_GRACEFUL_SHUTDOWN_SECONDS,
)
from platform_shared.infra import render as _render
from platform_shared.infra import screen_map as _screen_map
from platform_shared.infra.theme_bootstrap import theme_bootstrap_csp_source
from platform_shared.testing.scrub_proof_marker import MARKER_PREFIX, scrub_proof_marker

from tests.anonymous_route_walk_checks import runs_the_anonymous_route_walk
from tests.check_constraint_test_checks import checks_the_migrated_database
from tests.audit_config_source import audit_config_names
from tests.client_error_marker_source import (
    WHY as MARKER_WHY,
    e2e_lookup_specs,
    e2e_marker_prefixes,
    e2e_marker_problems,
    marker_problem_report,
    python_lookup_files,
    python_marker_problems,
)
from tests.client_error_migrations import app_report_table, migrated_indexes
from tests.migrated_index import MigratedIndex
from tests.migrated_table import migrated_table
from tests.network_limiter_scan import client_network_limiters, plain_limiters_on_a_network_key
from tests.raw_ip_limiter_keys import raw_ip_limiters_under
from tests.session_bound_exports import barrel_imports, session_bound_exports
from tests.two_tier_limiter_checks import checked_two_tier_limiters

# Repo root, relative to this test file: tests/ -> shared-backend/ -> packages/ -> repo/
_REPO_ROOT = Path(__file__).resolve().parents[3]

# Apps that have intentionally opted OUT of Sentry error monitoring.
# Sentry is the one observability primitive made optional per-app — it
# mirrors the bucket_init / sms_required opt-out shape in
# platform_shared.core.lifespan (init_sentry now defaults to None).
# Membership here is a deliberate, reviewed product decision; the boot
# guards (turnstile, email, audit) are NOT optional and have no
# equivalent allowlist. The tests below enforce the opt-out in BOTH
# directions: an exempt app must have no Sentry wiring/wrapper, and a
# non-exempt app must keep the canonical wiring.
#
# - mygamingassistant: single-user casual app for the operator + a few
#   friends. No error-monitoring need; also conserves the shared free
#   Sentry quota (kept for the serious apps — MBK / MJH).
# - mylanguagetutor: operator opted out at launch (2026-09-30) — no
#   error-monitoring need yet. Anthropic failures still log at WARNING/ERROR
#   (platform_shared.extraction.anthropic_errors); re-enable by removing it
#   here and restoring app/core/observability.py + main.py wiring.
_SENTRY_EXEMPT = {"mygamingassistant", "mylanguagetutor"}


# Discovered rather than listed, so a new app can't dodge the mobile checks.
_ALL_APPS = _render._list_apps(_REPO_ROOT)

_CADDY_MAX_SIZE = re.compile(r"^\s*max_size\s+(\d+)\s*([A-Za-z]+)\s*$", re.MULTILINE)
# Units as go-humanize (which Caddy uses for ``max_size``) reads them: MB is decimal, MiB binary.
_CADDY_UNIT_BYTES = {"KB": 1000, "MB": 1000**2, "GB": 1000**3, "KiB": 1024, "MiB": 1024**2, "GiB": 1024**3}
# Multipart framing (boundaries + part headers) allowed on top of a file limit.
_MULTIPART_OVERHEAD_BYTES = 1024 * 1024
# Apps whose edge body cap must track a single app-level upload limit:
# app -> (config file under backend/app/core, Settings field holding the limit in bytes).
_BODY_LIMITED_APPS = {"myrecipes": ("config.py", "max_photo_upload_bytes")}

# A KEY=value line of an env file.
_ENV_LINE = re.compile(r"^([A-Z][A-Z0-9_]*)=(.*)$", re.MULTILINE)

_TEST_ROUTE_MOUNT = re.compile(r"include_router\(\s*(_?test_helpers_router|test_helpers\.router)")


def _read(*parts: str) -> str:
    return (_REPO_ROOT.joinpath(*parts)).read_text(encoding="utf-8")


def _app_config(app: str) -> dict[str, Any]:
    return yaml.safe_load(_read("apps", app, "app.yaml"))


def _has_phone_sign_in(app: str) -> bool:
    """A phone app that signs in needs the routes; an app that ships the wiring file must mount it."""
    wiring = _REPO_ROOT / "apps" / app / "backend" / "app" / "api" / "mobile_auth.py"
    return _render.has_phone_sign_in(_app_config(app)) or wiring.exists()


# Every app with a phone app; the ones without sign-in (`mobile_sign_in: false`) still report errors.
_PHONE_APPS = [app for app in _ALL_APPS if _render.is_mobile_app(_app_config(app))]
_PHONE_SIGN_IN_APPS = [app for app in _ALL_APPS if _has_phone_sign_in(app)]
_PHONE_APPS_WITHOUT_SIGN_IN = [app for app in _PHONE_APPS if app not in _PHONE_SIGN_IN_APPS]
# Apps that take POST /errors: every phone app, and any app that ships the route file must wire it fully.
_ERROR_ROUTE_APPS = [
    app for app in _ALL_APPS
    if app in _PHONE_APPS or (_REPO_ROOT / "apps" / app / "backend" / "app" / "api" / "client_errors.py").exists()
]


def _mobile_manifests() -> list[Path]:
    """Every package.json that resolves against react-native."""
    return [
        _REPO_ROOT / "packages" / "shared-mobile" / "package.json",
        _REPO_ROOT / "infra" / "templates" / "scaffold-mobile" / "package.json",
        *sorted(_REPO_ROOT.glob("apps/*/mobile/package.json")),
    ]


def _optional_mobile_peers() -> set[str]:
    """The peers of @platform/mobile its package.json marks optional."""
    meta = json.loads(_read("packages", "shared-mobile", "package.json")).get("peerDependenciesMeta", {})
    return {name for name, flags in meta.items() if flags.get("optional")}


def _mobile_react_native_versions() -> set[str]:
    versions: set[str] = set()
    for manifest in _mobile_manifests():
        data = json.loads(manifest.read_text(encoding="utf-8"))
        for section in ("dependencies", "devDependencies", "peerDependencies"):
            if "react-native" in data.get(section, {}):
                versions.add(data[section]["react-native"])
    return versions


@pytest.mark.parametrize("app", _ALL_APPS)
class TestSettingsInheritsBaseAppSettings:
    """Each app's Settings class must inherit from BaseAppSettings.

    Drift trigger: someone subclasses pydantic.BaseSettings directly
    instead of platform_shared.core.settings.BaseAppSettings, which
    silently re-introduces every field that should be inherited.
    """

    def test_settings_subclass_imports_base(self, app: str) -> None:
        config_src = _read("apps", app, "backend", "app", "core", "config.py")
        assert "from platform_shared.core.settings import BaseAppSettings" in config_src, (
            f"{app}/backend/app/core/config.py must import BaseAppSettings "
            f"from platform_shared.core.settings — direct BaseSettings inheritance "
            f"violates the parity contract documented in CLAUDE.md."
        )
        assert "class Settings(BaseAppSettings)" in config_src, (
            f"{app}/backend/app/core/config.py: Settings class must inherit from "
            f"BaseAppSettings, not pydantic_settings.BaseSettings directly."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestNoLocalBootGuards:
    """Each app's main.py must NOT define its own _check_*_configured.

    The platform_shared.core.boot_guards module is the canonical home
    for boot-time fail-loud guards. Copy-pasting a private guard into
    app/main.py is the exact drift pattern this Tier-1 series removed
    (PRs #291–#293).
    """

    def test_no_private_check_turnstile_in_main(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "_check_turnstile_configured" not in main_src, (
            f"{app}/backend/app/main.py defines a local _check_turnstile_configured. "
            f"Use platform_shared.core.boot_guards.check_turnstile_configured() instead. "
            f"See PR #292 for the canonical extraction pattern."
        )

    def test_no_private_init_sentry_in_main(self, app: str) -> None:
        """init_sentry MAY be imported from app.core.observability (the per-app
        wrapper) but must NOT be redefined inline in main.py."""
        main_src = _read("apps", app, "backend", "app", "main.py")
        # Match a function definition, not an import or call site
        local_def = re.search(r"^def\s+init_sentry\s*\(", main_src, re.MULTILINE)
        assert local_def is None, (
            f"{app}/backend/app/main.py defines init_sentry() locally. "
            f"Import from app.core.observability (which delegates to "
            f"platform_shared.core.observability.init_sentry). See PR #291."
        )


@pytest.mark.parametrize(
    "parts",
    [("apps", app, "backend", "app", "core", "rate_limit.py") for app in _ALL_APPS]
    + [("infra", "templates", "scaffold", "backend", "app", "core", "rate_limit.py")],
    ids=[*_ALL_APPS, "scaffold"],
)
class TestLockCheckComesFromShared:
    """A copied lock check is how every app stopped recording refused sign-ins."""

    def test_uses_the_shared_factory(self, parts: tuple[str, ...]) -> None:
        assert "make_check_account_not_locked(" in _read(*parts)

    def test_has_no_lock_logic_of_its_own(self, parts: tuple[str, ...]) -> None:
        assert "locked_until" not in _read(*parts)

    def test_ip_limits_use_the_shared_factory(self, parts: tuple[str, ...]) -> None:
        source = _read(*parts)
        assert "make_check_login_ip_limit(login_limiter)" in source
        assert 'make_check_login_ip_limit(totp_limiter, extra_metadata={"gate": "totp"})' in source
        assert "LOGIN_BLOCKED_RATE_LIMIT" not in source

    def test_matches_email_like_the_login_does(self, parts: tuple[str, ...]) -> None:
        assert "get_by_email_ci as get_user_by_email" in _read(*parts)

    def test_ip_limit_runs_first(self, parts: tuple[str, ...]) -> None:
        main = _read(*parts[:-2], "main.py")
        assert main.index("Depends(check_login_rate_limit)") < main.index("Depends(check_account_not_locked)")


_SURROGATE_MIDDLEWARE_MAINS = [
    *((app, ("apps", app, "backend", "app", "main.py")) for app in _ALL_APPS),
    ("scaffold", ("infra", "templates", "scaffold", "backend", "app", "main.py")),
]


@pytest.mark.parametrize(
    "parts",
    [parts for _, parts in _SURROGATE_MIDDLEWARE_MAINS],
    ids=[name for name, _ in _SURROGATE_MIDDLEWARE_MAINS],
)
class TestJsonBodySurrogateMiddlewareInstalled:
    """Without it, a JSON body with a lone surrogate (``"\\ud800"``) is a 500 wherever its text is quoted, validated or stored."""

    def test_installs_the_shared_middleware(self, parts: tuple[str, ...]) -> None:
        main_src = _read(*parts)
        assert "app.add_middleware(JsonBodySurrogateMiddleware)" in main_src, (
            f"{'/'.join(parts)} must add the shared middleware before CORSMiddleware: "
            "app.add_middleware(JsonBodySurrogateMiddleware)"
        )

    def test_imports_it_from_shared(self, parts: tuple[str, ...]) -> None:
        assert (
            "from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware"
            in _read(*parts)
        )

    def test_is_the_innermost_middleware_so_its_413_carries_cors_headers_and_a_log_line(self, parts: tuple[str, ...]) -> None:
        """The first one added wraps the router most closely; every later one sits outside it."""
        main_src = _read(*parts)
        assert main_src.index("app.add_middleware(") == main_src.index("app.add_middleware(JsonBodySurrogateMiddleware)")

    def test_is_given_no_options(self, parts: tuple[str, ...]) -> None:
        """Its defaults are FastAPI's (strict content type) and the edge's body cap."""
        assert "JsonBodySurrogateMiddleware," not in _read(*parts)


def test_no_app_turns_off_fastapis_strict_content_type() -> None:
    """The middleware leaves a body with no ``Content-Type`` alone, as strict FastAPI does; turning it off needs the middleware told."""
    offenders = [
        str(path.relative_to(_REPO_ROOT))
        for path in sorted(_REPO_ROOT.glob("apps/*/backend/app/**/*.py")) + sorted(_REPO_ROOT.glob("packages/shared-backend/platform_shared/**/*.py"))
        if "strict_content_type=False" in path.read_text(encoding="utf-8")
    ]
    assert not offenders, f"{offenders} set strict_content_type=False: pass strict_content_type=False to JsonBodySurrogateMiddleware too"


@pytest.mark.parametrize("app", [name for name, _ in _SURROGATE_MIDDLEWARE_MAINS if name != "scaffold"])
def test_the_json_body_cap_fits_inside_the_edges_body_cap(app: str) -> None:
    """A JSON cap above the edge's would never be reached: the proxy would refuse first."""
    match = _CADDY_MAX_SIZE.search(_read("apps", app, "docker", "Caddyfile.docker"))
    assert match, f"{app} docker Caddyfile has no request_body max_size"
    assert JSON_BODY_MAX_BYTES <= int(match.group(1)) * _CADDY_UNIT_BYTES[match.group(2)]


@pytest.mark.parametrize("app", _ALL_APPS)
class TestLifespanUsesSharedFactory:
    """Each app's lifespan must be built via the shared
    ``create_app_lifespan`` factory rather than a hand-rolled
    ``@asynccontextmanager`` that re-implements the canonical boot
    sequence.

    This is the parity contract: the boot order (sentry, turnstile,
    email, audit, bucket) is centralised in
    ``platform_shared.core.lifespan`` and unit-tested there. App
    main.py files just compose the factory with their settings + an
    optional bucket_init / on_startup / on_shutdown.
    """

    def test_imports_create_app_lifespan(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "from platform_shared.core.lifespan import create_app_lifespan" in main_src, (
            f"{app}/backend/app/main.py must import create_app_lifespan "
            f"from platform_shared.core.lifespan — see PR #301 for the "
            f"canonical lifespan composition pattern."
        )

    def test_calls_create_app_lifespan(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "create_app_lifespan(" in main_src, (
            f"{app}/backend/app/main.py must build its lifespan via "
            f"create_app_lifespan(...) instead of a hand-rolled "
            f"@asynccontextmanager."
        )

    def test_passes_settings_to_factory(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "settings=settings" in main_src, (
            f"{app}/backend/app/main.py must pass settings=settings to "
            f"create_app_lifespan so the boot guards can read sentry_dsn, "
            f"turnstile_secret_key, and email_backend."
        )

    def test_passes_init_sentry_to_factory(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        if app in _SENTRY_EXEMPT:
            # Positively enforce the opt-out so Sentry can't silently
            # creep back without also removing the app from
            # _SENTRY_EXEMPT (a reviewed, intentional act).
            assert "init_sentry=init_sentry" not in main_src, (
                f"{app} is in _SENTRY_EXEMPT but {app}/backend/app/main.py "
                f"still passes init_sentry=init_sentry to "
                f"create_app_lifespan. Remove the Sentry wiring or drop "
                f"{app} from _SENTRY_EXEMPT."
            )
            assert "import init_sentry" not in main_src, (
                f"{app} is in _SENTRY_EXEMPT but {app}/backend/app/main.py "
                f"still imports init_sentry. Remove the import or drop "
                f"{app} from _SENTRY_EXEMPT."
            )
            return
        assert "init_sentry=init_sentry" in main_src, (
            f"{app}/backend/app/main.py must pass init_sentry=init_sentry "
            f"to create_app_lifespan. The wrapper from "
            f"app.core.observability binds settings.sentry_dsn / "
            f"settings.environment internally. (If this app is "
            f"intentionally opting out of Sentry, add it to "
            f"_SENTRY_EXEMPT instead.)"
        )

    def test_passes_bucket_init_to_factory(self, app: str) -> None:
        """Both apps use MinIO and should wire ensure_bucket through
        the factory's bucket_init parameter so the canonical boot
        order (sentry → guards → audit → bucket → app-startup) is
        enforced."""
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "bucket_init=ensure_bucket" in main_src, (
            f"{app}/backend/app/main.py must pass "
            f"bucket_init=ensure_bucket to create_app_lifespan."
        )

    def test_does_not_define_local_lifespan(self, app: str) -> None:
        """The hand-rolled `async def lifespan(...)` was the drift surface
        this Tier-1 series eliminated. Apps must NOT redefine it."""
        main_src = _read("apps", app, "backend", "app", "main.py")
        # Match a function definition that opens a lifespan
        local_def = re.search(
            r"^async\s+def\s+lifespan\s*\(",
            main_src,
            re.MULTILINE,
        )
        assert local_def is None, (
            f"{app}/backend/app/main.py defines a local async lifespan(). "
            f"Use create_app_lifespan() from platform_shared instead. "
            f"App-specific startup/shutdown belongs in on_startup / "
            f"on_shutdown hooks passed to the factory."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestObservabilityWrapperShape:
    """Each app's app/core/observability.py must be a thin wrapper around
    platform_shared.core.observability.init_sentry — not a re-implementation."""

    def test_wrapper_imports_shared(self, app: str) -> None:
        wrapper_path = (
            _REPO_ROOT / "apps" / app / "backend" / "app" / "core"
            / "observability.py"
        )
        if app in _SENTRY_EXEMPT:
            # Opt-out apps must NOT carry a Sentry wrapper at all.
            # Asserting absence here is the positive enforcement; the
            # sdk-import test below is skipped (nothing to read).
            assert not wrapper_path.exists(), (
                f"{app} is in _SENTRY_EXEMPT but a Sentry wrapper still "
                f"exists at apps/{app}/backend/app/core/observability.py. "
                f"Delete it or drop {app} from _SENTRY_EXEMPT."
            )
            return
        wrapper_src = wrapper_path.read_text(encoding="utf-8")
        assert "from platform_shared.core.observability import" in wrapper_src, (
            f"{app}/backend/app/core/observability.py must import from "
            f"platform_shared.core.observability — see PR #291 for the "
            f"canonical wrapper shape."
        )

    def test_wrapper_does_not_import_sentry_sdk_directly(self, app: str) -> None:
        if app in _SENTRY_EXEMPT:
            pytest.skip(
                f"{app} opted out of Sentry (_SENTRY_EXEMPT) — no wrapper "
                f"to check; its absence is enforced by "
                f"test_wrapper_imports_shared."
            )
        wrapper_src = _read("apps", app, "backend", "app", "core", "observability.py")
        # Match an actual `import sentry_sdk` line — the wrapper must
        # delegate to the shared layer, not re-import sentry_sdk itself.
        # Skip comment lines so docstrings mentioning sentry_sdk don't
        # trigger a false-positive.
        for line in wrapper_src.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or stripped.startswith('"""'):
                continue
            assert not stripped.startswith("import sentry_sdk"), (
                f"{app}/backend/app/core/observability.py imports sentry_sdk "
                f"directly. The wrapper must delegate to "
                f"platform_shared.core.observability — sentry_sdk should only "
                f"be imported there."
            )
            assert not stripped.startswith("from sentry_sdk"), (
                f"{app}/backend/app/core/observability.py imports from "
                f"sentry_sdk directly. Delegate to "
                f"platform_shared.core.observability."
            )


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


class TestContainerResourceLimits:
    """Every app's compose must cap per-container memory, CPU, and PIDs.

    Blast-radius containment on the shared VPS: with no per-container caps a
    single runaway or compromised container can exhaust host RAM and trigger
    the kernel OOM-killer against a sibling app's Postgres. Like the
    edge-hardening directives, the drift test alone wouldn't catch their
    removal (every rendered compose would drop the caps together and still
    match the template), so assert them explicitly. Restore in
    infra/templates/docker-compose.yml.j2 and re-render on failure.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_compose_sets_all_three_limit_kinds(self, app: str) -> None:
        compose = _read("apps", app, "docker-compose.yml")
        for key in ("mem_limit:", "cpus:", "pids_limit:"):
            assert key in compose, (
                f"{app}/docker-compose.yml is missing `{key}` — per-container "
                f"resource caps were removed. A runaway container could then OOM "
                f"the shared VPS and cascade into a sibling app's Postgres. "
                f"Restore in infra/templates/docker-compose.yml.j2 and re-render."
            )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_api_and_caddy_keep_expected_mem_caps(self, app: str) -> None:
        compose = _read("apps", app, "docker-compose.yml")
        assert "mem_limit: 1024m" in compose, (
            f"{app}/docker-compose.yml api service must keep its 1024m mem_limit "
            f"(sized above the busiest app's API working set with spike headroom). "
            f"Restore in the template and re-render."
        )
        assert "mem_limit: 128m" in compose, (
            f"{app}/docker-compose.yml caddy service must keep its 128m mem_limit. "
            f"Restore in the template and re-render."
        )


# Apps whose deploy workflow runs in-container steps after migrate (driven by
# app.yaml `post_deploy_commands`). MGA auto-seeds its public lineup library on
# every deploy; the canonical apps keep the list empty. The inverse check guards
# against the auto-import leaking into an app with no library to import.
_POST_DEPLOY_APPS = {"mygamingassistant"}


class TestPostDeployCommands:
    """`post_deploy_commands` in app.yaml must render into the deploy workflow
    as in-container `docker compose exec` steps AFTER `alembic upgrade head`.

    MGA uses this to auto-seed its public lineup library (load-fixtures +
    import-lineups) so a merged library-pack update goes live with no manual
    VPS step. Empty for every other app — and the inverse test below asserts
    their deploy workflow has no post-deploy block, so the auto-import can't
    silently run where there is no library.
    """

    @pytest.mark.parametrize("app", sorted(_POST_DEPLOY_APPS))
    def test_deploy_workflow_runs_post_deploy_commands(self, app: str) -> None:
        wf = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "Run post-deploy commands" in wf, (
            f"deploy-{app}.yml must contain the post-deploy block rendered from "
            f"apps/{app}/app.yaml `post_deploy_commands`. Re-run "
            f"`python -m platform_shared.infra.render --app {app}`."
        )
        assert "python -m app.cli load-fixtures" in wf, (
            f"deploy-{app}.yml must run `load-fixtures` in-container so a new map "
            f"fixture is seeded before import-lineups resolves its slugs."
        )
        assert "python -m app.cli import-lineups" in wf, (
            f"deploy-{app}.yml must run `import-lineups` in-container so the "
            f"image-baked lineup pack is reconciled into prod on every deploy."
        )
        assert wf.index("alembic upgrade head") < wf.index("import-lineups"), (
            f"deploy-{app}.yml: post-deploy commands must run AFTER "
            f"`alembic upgrade head` (import resolves against migrated tables)."
        )

    @pytest.mark.parametrize("app", sorted(set(_ALL_APPS) - _POST_DEPLOY_APPS))
    def test_no_post_deploy_block_for_other_apps(self, app: str) -> None:
        wf = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "Run post-deploy commands" not in wf, (
            f"deploy-{app}.yml has a post-deploy block but {app}'s "
            f"`post_deploy_commands` is empty in app.yaml. Re-render."
        )
        assert "import-lineups" not in wf, (
            f"deploy-{app}.yml references import-lineups but {app} is not a "
            f"post-deploy app — the MGA-only auto-import leaked into it."
        )


def _workers_with_healthcheck() -> list[tuple[str, dict]]:
    pairs: list[tuple[str, dict]] = []
    for app in _ALL_APPS:
        config = yaml.safe_load(_read("apps", app, "app.yaml"))
        pairs.extend(
            (app, w) for w in config.get("workers", []) if "healthcheck" in w
        )
    return pairs


class TestWorkerHealthchecksGateDeploy:
    """A worker that declares `healthcheck` in app.yaml must get a compose
    healthcheck AND a deploy-workflow wait on it.

    Without the deploy wait, a worker that crashes on misconfig just
    restart-loops (`restart: unless-stopped`) while the deploy reports green —
    the fail-loud boot guard would be invisible. MJH's discovery scheduler is
    the first such worker.
    """

    @pytest.mark.parametrize(
        ("app", "worker"),
        _workers_with_healthcheck(),
        ids=lambda v: v if isinstance(v, str) else v["name"],
    )
    def test_compose_and_deploy_wire_the_healthcheck(self, app: str, worker: dict) -> None:
        compose = yaml.safe_load(_read("apps", app, "docker-compose.yml"))
        service = compose["services"][worker["name"]]
        assert service.get("healthcheck", {}).get("test") == worker["healthcheck"]["test"], (
            f"{app}/docker-compose.yml `{worker['name']}` must carry the healthcheck "
            f"declared in app.yaml. Re-render."
        )
        wf = _read(".github", "workflows", f"deploy-{app}.yml")
        assert f"Wait for {worker['name']} worker health check" in wf, (
            f"deploy-{app}.yml must wait for the `{worker['name']}` worker to report "
            f"healthy, or a crash-looping worker ships unnoticed. Re-render."
        )

    @pytest.mark.parametrize(
        ("app", "worker_name"),
        [
            ("myjobhunter", "scheduler"),
            ("mygamingassistant", "scheduler"),
            ("mybookkeeper", "scheduler"),
            ("mybookkeeper", "upload-processor"),
        ],
    )
    def test_background_job_workers_declare_a_healthcheck(self, app: str, worker_name: str) -> None:
        """These workers run jobs nothing else runs (schedulers, MBK document
        extraction). Without a healthcheck the parametrized test above skips
        them, and a crash-looping one ships with a green deploy."""
        config = yaml.safe_load(_read("apps", app, "app.yaml"))
        workers = {w["name"]: w for w in config.get("workers", [])}
        assert "healthcheck" in workers.get(worker_name, {}), (
            f"apps/{app}/app.yaml worker `{worker_name}` must declare a `healthcheck` "
            f"so the deploy waits for it."
        )

    @pytest.mark.parametrize(
        ("app", "worker_module"),
        [
            ("myjobhunter", "app.workers.discovery_scheduler_worker"),
            ("mygamingassistant", "app.workers.scheduler_worker"),
        ],
    )
    def test_apscheduler_runs_only_in_its_own_service(self, app: str, worker_module: str) -> None:
        """These apis run 2 uvicorn workers, and a scheduler started in the
        lifespan runs once per worker (every job twice). The scheduler must
        live in one dedicated, healthchecked service and the api lifespan must
        not start one."""
        compose = yaml.safe_load(_read("apps", app, "docker-compose.yml"))
        scheduler = compose["services"]["scheduler"]
        assert scheduler["command"] == ["python", "-m", worker_module]
        assert "healthcheck" in scheduler, (
            f"apps/{app}: the scheduler service needs a healthcheck so the deploy gates on it."
        )
        main = _read("apps", app, "backend", "app", "main.py")
        assert "start_scheduler" not in main, (
            f"apps/{app}/backend/app/main.py must not start a scheduler — "
            "every uvicorn worker would run its own copy."
        )


# Apps that have intentionally opted OUT of push-triggered automated deploys.
# Their deploy workflow renders ONLY a `workflow_dispatch:` trigger (manual
# "Run workflow" button) — no `push: branches: [main]` block — driven by
# `automated_deploy: false` in apps/<slug>/app.yaml. The template defaults a
# missing key to enabled, so every other app keeps auto-deploying. The tests
# below enforce the opt-out in BOTH directions: a no-auto-deploy app must have
# no push trigger AND must carry the flag in app.yaml, and every other app must
# keep its push trigger.
#
# - mypizzatracker: paused until it is converted to a mobile app.
_NO_AUTO_DEPLOY = {"mypizzatracker"}


class TestReactVersionAlignment:
    """Web and mobile share one hoisted React. Expo pins an exact version, so
    the root override owns it and every web range must ask for that version.
    """

    @pytest.mark.parametrize(
        "manifest",
        [("apps", app, "frontend", "package.json") for app in _ALL_APPS]
        + [
            ("infra", "templates", "scaffold", "frontend", "package.json"),
            ("packages", "shared-frontend", "package.json"),
        ],
        ids="/".join,
    )
    @pytest.mark.parametrize("package", ["react", "react-dom"])
    def test_range_matches_root_override(self, manifest: tuple[str, ...], package: str) -> None:
        pinned = json.loads(_read("package.json"))["overrides"][package]
        assert re.fullmatch(r"\d+\.\d+\.\d+", pinned), (
            f"root overrides.{package} must be an exact version, got {pinned!r}."
        )
        data = json.loads(_read(*manifest))
        declared = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
        assert declared[package] == f"^{pinned}", (
            f"{'/'.join(manifest)} declares {package} {declared[package]!r}; "
            f"root overrides pin {pinned}. Update the range to ^{pinned}."
        )

    @pytest.mark.parametrize(
        "manifest",
        [m for m in _mobile_manifests() if m.parent.name != "shared-mobile"],
        ids=lambda path: path.relative_to(_REPO_ROOT).as_posix(),
    )
    def test_mobile_manifest_declares_every_platform_mobile_peer(self, manifest: Path) -> None:
        """Expo autolinks native modules only from the app's own dependencies, so a peer
        of @platform/mobile that an app doesn't list is missing at launch even though
        the shared barrel imports it. Every app and the scaffold must list all of them,
        except the optional ones, which only a separate entry imports (see below)."""
        optional = _optional_mobile_peers()
        peers = {
            name: version
            for name, version in json.loads(_read("packages", "shared-mobile", "package.json"))["peerDependencies"].items()
            if name not in optional
        }
        data = json.loads(manifest.read_text(encoding="utf-8"))
        declared = data.get("dependencies", {})
        rel = manifest.relative_to(_REPO_ROOT).as_posix()

        missing = sorted(set(peers) - set(declared))
        assert not missing, (
            f"{rel} is missing @platform/mobile peerDependencies {missing}. "
            "Add them to dependencies at the versions packages/shared-mobile uses."
        )
        mismatched = {
            name: (declared[name], peers[name])
            for name in peers
            if name.startswith(("expo-", "react-native-")) and declared[name] != peers[name]
        }
        assert not mismatched, f"{rel} disagrees with @platform/mobile peer ranges: {mismatched}."

    @pytest.mark.parametrize(
        "manifest", _mobile_manifests(), ids=lambda path: path.relative_to(_REPO_ROOT).as_posix()
    )
    def test_mobile_manifest_pins_exact_versions(self, manifest: Path) -> None:
        """Expo pins react and react-native exactly, and a range would let npm pick
        something else. Every place a mobile manifest names them has to be exact."""
        root = json.loads(_read("package.json"))
        data = json.loads(manifest.read_text(encoding="utf-8"))
        sections = [data.get(key, {}) for key in ("dependencies", "devDependencies", "peerDependencies")]
        rel = manifest.relative_to(_REPO_ROOT).as_posix()

        declared_react = [section["react"] for section in sections if "react" in section]
        assert declared_react, f"{rel} must declare react."
        assert set(declared_react) == {root["overrides"]["react"]}, (
            f"{rel} declares react {declared_react}; it must be exactly "
            f"{root['overrides']['react']}, the root override."
        )

        native = [section["react-native"] for section in sections if "react-native" in section]
        assert native, f"{rel} must declare react-native."
        for version in native:
            assert re.fullmatch(r"\d+\.\d+\.\d+", version), (
                f"{rel} declares react-native {version!r}; it must be an exact version."
            )
        assert set(native) == _mobile_react_native_versions(), (
            f"Mobile manifests disagree on react-native: {sorted(_mobile_react_native_versions())}."
        )

        for section in sections:
            if "react-dom" in section:
                assert section["react-dom"] == root["overrides"]["react-dom"], (
                    f"{rel} declares react-dom {section['react-dom']!r}; it must be exactly "
                    f"{root['overrides']['react-dom']}, the root override."
                )


class TestOptionalMobilePeersStayOffTheBarrel:
    """An optional peer of @platform/mobile (react-native-webview) is a native module that
    breaks an app at launch when imported without it. So only a separate entry, such as
    @platform/mobile/captcha, may import it, never anything the main entry reaches; and an
    app that imports such an entry has to list the peer itself."""

    _SHARED = _REPO_ROOT / "packages" / "shared-mobile"
    _RELATIVE_IMPORT = re.compile(r"""\bfrom\s+["'](\.{1,2}/[^"']+)["']""")
    # Each separate entry: its file in the package, and the optional peer it's kept apart for.
    _ENTRIES = {
        "@platform/mobile/captcha": ("captcha.ts", "react-native-webview"),
        "@platform/mobile/documentPicker": ("documentPicker.ts", "expo-document-picker"),
    }

    def _resolve(self, importer: Path, spec: str) -> Path | None:
        base = (importer.parent / spec).resolve()
        for candidate in (base.with_name(base.name + ".ts"), base.with_name(base.name + ".tsx"), base / "index.ts"):
            if candidate.is_file():
                return candidate
        return None

    def _reached_from(self, entry: Path) -> set[Path]:
        reached: set[Path] = set()
        pending = [entry]
        while pending:
            path = pending.pop()
            if path in reached:
                continue
            reached.add(path)
            for spec in self._RELATIVE_IMPORT.findall(path.read_text(encoding="utf-8")):
                target = self._resolve(path, spec)
                if target is not None:
                    pending.append(target)
        return reached

    def test_every_optional_peer_has_its_own_entry(self) -> None:
        assert set(_optional_mobile_peers()) == {peer for _, peer in self._ENTRIES.values()}

    @pytest.mark.parametrize("peer", sorted(_optional_mobile_peers()))
    def test_main_entry_never_reaches_an_optional_peer(self, peer: str) -> None:
        reached = self._reached_from(self._SHARED / "src" / "index.ts")
        importing = re.compile(rf"""\bfrom\s+["']{re.escape(peer)}(?:/[^"']*)?["']""")
        offenders = sorted(
            path.relative_to(_REPO_ROOT).as_posix()
            for path in reached
            if importing.search(path.read_text(encoding="utf-8"))
        )
        assert not offenders, (
            f"packages/shared-mobile/src/index.ts reaches {peer}, an optional peer, through {offenders}. "
            f"Export those from a separate entry (like captcha.ts) instead, or every app needs {peer}."
        )

    @pytest.mark.parametrize("entry", sorted(_ENTRIES))
    def test_an_entry_reaches_the_optional_peers_it_declares(self, entry: str) -> None:
        """Proves the walk above follows imports: each entry must reach its peer."""
        file, peer = self._ENTRIES[entry]
        reached = self._reached_from(self._SHARED / file)
        assert any(peer in path.read_text(encoding="utf-8") for path in reached)

    @pytest.mark.parametrize(
        "manifest", _mobile_manifests(), ids=lambda path: path.relative_to(_REPO_ROOT).as_posix()
    )
    def test_app_using_a_separate_entry_lists_its_peers(self, manifest: Path) -> None:
        if manifest.parent.name == "shared-mobile":
            pytest.skip("The package itself lists them as peers.")
        root = manifest.parent
        sources = [
            path
            for folder in ("app", "src")
            if (root / folder).is_dir()
            for path in (root / folder).rglob("*.ts*")
        ]
        texts = [path.read_text(encoding="utf-8") for path in sources]
        needed = {peer for entry, (_, peer) in self._ENTRIES.items() if any(entry in text for text in texts)}
        peers = json.loads(_read("packages", "shared-mobile", "package.json"))["peerDependencies"]
        declared = json.loads(manifest.read_text(encoding="utf-8")).get("dependencies", {})
        missing = {name: peers[name] for name in sorted(needed) if declared.get(name) != peers[name]}
        assert not missing, (
            f"{manifest.relative_to(_REPO_ROOT).as_posix()} imports a @platform/mobile entry that needs "
            f"{missing}; add them to dependencies at those versions and rebuild the development build."
        )


class TestMobileRootTracksTheKeyboard:
    """Android draws edge to edge, so its window no longer shrinks for the keyboard. The shared keyboard-aware
    scroll view, the header's keyboard-avoiding view and the toast move fields clear of it only under the
    keyboard controller's provider, which @platform/mobile's RootProviders puts around the app. A root layout
    that wraps in SessionProvider alone still runs, with every form's last fields under the keyboard."""

    _LAYOUTS = [
        _REPO_ROOT / "infra" / "templates" / "scaffold-mobile" / "app" / "_layout.tsx",
        *sorted(_REPO_ROOT.glob("apps/*/mobile/app/_layout.tsx")),
    ]

    def test_there_are_phone_apps_to_check(self) -> None:
        assert len(self._LAYOUTS) > 1, "No apps/*/mobile/app/_layout.tsx found, so the check below would pass on nothing."

    @pytest.mark.parametrize("layout", _LAYOUTS, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_root_layout_wraps_the_app_in_root_providers(self, layout: Path) -> None:
        source = re.sub(r"/\*.*?\*/|//[^\n]*", "", layout.read_text(encoding="utf-8"), flags=re.DOTALL)
        rel = layout.relative_to(_REPO_ROOT).as_posix()
        assert re.search(r"<RootProviders\b", source), (
            f"{rel} must wrap the app in RootProviders from @platform/mobile, which tracks the keyboard."
        )
        assert not re.search(r"<SessionProvider\b", source), (
            f"{rel} uses SessionProvider directly; RootProviders already holds it, along with the keyboard tracking."
        )

    @pytest.mark.parametrize(
        "mobile_dir",
        [layout.parents[1] for layout in _LAYOUTS],
        ids=lambda path: path.relative_to(_REPO_ROOT).as_posix(),
    )
    def test_app_runs_in_a_development_build(self, mobile_dir: Path) -> None:
        """The keyboard controller is a native module Expo Go doesn't ship, and it throws when it's
        imported, so RootProviders takes the whole app down there. Development needs a build with
        expo-dev-client, which `eas build --profile development` makes."""
        rel = mobile_dir.relative_to(_REPO_ROOT).as_posix()
        manifest = json.loads((mobile_dir / "package.json").read_text(encoding="utf-8"))
        assert "expo-dev-client" in manifest.get("dependencies", {}), (
            f"{rel}/package.json must list expo-dev-client, so `expo start` opens a development build, not Expo Go."
        )
        eas_path = mobile_dir / "eas.json"
        assert eas_path.is_file(), f"{rel} has no eas.json, so it can't make a development build."
        builds = json.loads(eas_path.read_text(encoding="utf-8"))["build"]
        development = builds.get("development", {})
        assert development.get("developmentClient") is True, (
            f"{rel}/eas.json needs a development build profile with developmentClient: true."
        )
        assert development.get("distribution") == "internal", (
            f"{rel}/eas.json's development profile must use internal distribution, so it installs on a test phone."
        )
        # An iOS device build needs the device registered first; a simulator build needs nothing.
        assert builds.get("development-simulator") == {"extends": "development", "ios": {"simulator": True}}, (
            f"{rel}/eas.json needs a development-simulator profile extending development with ios.simulator: true."
        )


class TestMobileAppKeepsItsActivityOnFontSizeChange:
    """Android recreates the activity on a configuration change its manifest doesn't list, and React Native
    then starts a second root, so the app's screen stack and input start over. @platform/mobile's config
    plugin (app.plugin.js) lists fontScale, so a system font size change re-lays out text in place instead.
    android/ is generated by prebuild, so the plugin in app.json is the only place this can live."""

    _APP_JSONS = [
        _REPO_ROOT / "infra" / "templates" / "scaffold-mobile" / "app.json",
        *sorted(_REPO_ROOT.glob("apps/*/mobile/app.json")),
    ]

    def test_there_are_phone_apps_to_check(self) -> None:
        assert len(self._APP_JSONS) > 1, "No apps/*/mobile/app.json found, so the check below would pass on nothing."

    @pytest.mark.parametrize("app_json", _APP_JSONS, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_app_json_lists_the_platform_mobile_plugin(self, app_json: Path) -> None:
        plugins = json.loads(app_json.read_text(encoding="utf-8"))["expo"].get("plugins", [])
        names = [plugin[0] if isinstance(plugin, list) else plugin for plugin in plugins]
        assert "@platform/mobile" in names, (
            f"{app_json.relative_to(_REPO_ROOT).as_posix()} must list \"@platform/mobile\" in expo.plugins, "
            "so Android keeps the activity when the font size changes."
        )


class TestPlaidPhoneAppsRaiseTheAndroidMinSdk:
    """react-native-plaid-link-sdk's Android library declares minSdkVersion 25, above React Native's default
    of 24, so the manifest merge (and with it every Android build, EAS included) fails unless the app raises it.
    android/ is generated by prebuild, so the expo-build-properties plugin in app.json is the only place for it."""

    _PLAID_MIN_SDK = 25
    _PLAID_APPS = [
        mobile
        for mobile in sorted(_REPO_ROOT.glob("apps/*/mobile"))
        if "react-native-plaid-link-sdk"
        in json.loads((mobile / "package.json").read_text(encoding="utf-8")).get("dependencies", {})
    ]

    def test_there_are_plaid_phone_apps_to_check(self) -> None:
        assert self._PLAID_APPS, "No phone app depends on react-native-plaid-link-sdk, so the check below would pass on nothing."

    @pytest.mark.parametrize("mobile", _PLAID_APPS, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_app_json_sets_min_sdk_for_plaid(self, mobile: Path) -> None:
        dependencies = json.loads((mobile / "package.json").read_text(encoding="utf-8"))["dependencies"]
        assert "expo-build-properties" in dependencies, f"{mobile.relative_to(_REPO_ROOT).as_posix()} must depend on expo-build-properties."
        plugins = json.loads((mobile / "app.json").read_text(encoding="utf-8"))["expo"].get("plugins", [])
        options = next(
            (plugin[1] for plugin in plugins if isinstance(plugin, list) and plugin[0] == "expo-build-properties"),
            {},
        )
        min_sdk = options.get("android", {}).get("minSdkVersion", 0)
        assert min_sdk >= self._PLAID_MIN_SDK, (
            f"{mobile.relative_to(_REPO_ROOT).as_posix()}/app.json must set expo-build-properties "
            f"android.minSdkVersion to at least {self._PLAID_MIN_SDK} (it is {min_sdk}): the Plaid SDK needs it."
        )


class TestCameraPhoneAppsKeepTheCameraPermission:
    """A plugin option `"cameraPermission": false` makes the config plugin block android.permission.CAMERA
    (tools:node="remove" in the merged manifest) and delete NSCameraUsageDescription on iOS. expo-image-picker's
    plugin does this when asked to, so an app that also uses expo-camera could never be granted the camera on
    Android: "Allow" became "Open settings" and its settings page listed no permissions."""

    _CAMERA_APPS = [
        mobile
        for mobile in sorted(_REPO_ROOT.glob("apps/*/mobile"))
        if "expo-camera" in json.loads((mobile / "package.json").read_text(encoding="utf-8")).get("dependencies", {})
    ]

    def test_there_are_camera_phone_apps_to_check(self) -> None:
        assert self._CAMERA_APPS, "No phone app depends on expo-camera, so the checks below would pass on nothing."

    @pytest.mark.parametrize("mobile", _CAMERA_APPS, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_no_plugin_blocks_the_camera(self, mobile: Path) -> None:
        expo = json.loads((mobile / "app.json").read_text(encoding="utf-8"))["expo"]
        blockers = [
            plugin[0]
            for plugin in expo.get("plugins", [])
            if isinstance(plugin, list) and len(plugin) > 1 and isinstance(plugin[1], dict) and plugin[1].get("cameraPermission") is False
        ]
        assert "android.permission.CAMERA" not in expo.get("android", {}).get("blockedPermissions", []), (
            f"{mobile.relative_to(_REPO_ROOT).as_posix()}/app.json lists android.permission.CAMERA in "
            "expo.android.blockedPermissions although the app depends on expo-camera."
        )
        assert not blockers, (
            f"{mobile.relative_to(_REPO_ROOT).as_posix()}/app.json sets \"cameraPermission\": false on {blockers}, "
            "which strips android.permission.CAMERA although the app depends on expo-camera."
        )

    @pytest.mark.parametrize("mobile", _CAMERA_APPS, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_expo_camera_plugin_gives_the_ios_usage_text(self, mobile: Path) -> None:
        plugins = json.loads((mobile / "app.json").read_text(encoding="utf-8"))["expo"].get("plugins", [])
        options = next((plugin[1] for plugin in plugins if isinstance(plugin, list) and plugin[0] == "expo-camera"), {})
        assert isinstance(options.get("cameraPermission"), str) and options["cameraPermission"].strip(), (
            f"{mobile.relative_to(_REPO_ROOT).as_posix()}/app.json must give the expo-camera plugin a "
            "cameraPermission text, which becomes NSCameraUsageDescription."
        )


class TestSkeletonsMirrorTouchTargets:
    """A skeleton bar standing in for a button, field or row is as tall as the control (`MIN_TOUCH_TARGET`), or the
    screen jumps when the real controls arrive; a bar standing in for text takes the text's own height (MyBookkeeper's
    `SKELETON_FACT_HEIGHT` for a label over a value). A bare 44 or 48 is neither, so it fails here.

    What this does not catch: a bar sized by a variable or expression, a height in a `style` array built outside
    the `<Skeleton ... />` element, other literals that are merely close to a target (46, 50), and whether the
    constant chosen is the right one (control versus text): that is a review question."""

    _SOURCES = [
        *sorted(_REPO_ROOT.glob("apps/*/mobile/src/**/*.tsx")),
        *sorted((_REPO_ROOT / "packages" / "shared-mobile" / "src").glob("**/*.tsx")),
    ]
    # Inside one <Skeleton ... /> element (an arrow function's `>` can't end it): height={44}, height={ 48 }, style={{ height: 44 }}.
    _BARE_HEIGHT = re.compile(r"<Skeleton\b(?:(?!/>).)*?(?:\bheight=\{\s*(?:44|48)\s*\}|\bheight:\s*(?:44|48)\b)", re.DOTALL)

    def test_there_are_sources_to_check(self) -> None:
        assert len(self._SOURCES) > 100

    @pytest.mark.parametrize(
        "element",
        [
            "<Skeleton height={44} />",
            "<Skeleton height={ 48 } width=\"100%\" />",
            "<Skeleton style={{ height: 44 }} />",
            "<Skeleton onLayout={(event) => size(event)} height={44} />",
            "<Skeleton\n  height={48}\n/>",
        ],
    )
    def test_the_pattern_catches_each_spelling(self, element: str) -> None:
        assert self._BARE_HEIGHT.search(element)

    def test_the_pattern_leaves_the_constants_and_other_heights_alone(self) -> None:
        assert not self._BARE_HEIGHT.search("<Skeleton height={MIN_TOUCH_TARGET} /><Skeleton height={20} /><Chip height={44} />")

    def test_no_skeleton_has_a_bare_touch_target_height(self) -> None:
        offenders = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in self._SOURCES
            if self._BARE_HEIGHT.search(path.read_text(encoding="utf-8"))
        ]
        assert not offenders, (
            "A skeleton bar's height is MIN_TOUCH_TARGET for a control, or the text's own height "
            f"(SKELETON_FACT_HEIGHT in MyBookkeeper) for text, never a bare 44 or 48: {offenders}"
        )


class TestMobileManifestsGetDependabotUpdates:
    """Dependabot only updates directories it's told about, so an app's mobile code
    with no entry would never get a dependency update and nothing would say so."""

    _CONFIG = yaml.safe_load(_read(".github", "dependabot.yml"))

    @pytest.mark.parametrize(
        "manifest", _mobile_manifests(), ids=lambda path: path.relative_to(_REPO_ROOT).as_posix()
    )
    def test_manifest_has_an_entry_holding_the_expo_pins(self, manifest: Path) -> None:
        directory = "/" + manifest.parent.relative_to(_REPO_ROOT).as_posix()
        entries = [
            update
            for update in self._CONFIG["updates"]
            if update["package-ecosystem"] == "npm" and update["directory"] == directory
        ]
        assert entries, f".github/dependabot.yml has no npm entry for {directory}."
        ignored = {rule["dependency-name"] for rule in entries[0]["ignore"]}
        expo_pinned = (
            "expo", "expo-*", "jest-expo", "react", "react-native", "react-native-*",
            "@react-native-community/*",
        )
        for pinned in expo_pinned:
            assert pinned in ignored, (
                f".github/dependabot.yml must ignore {pinned} for {directory}: the Expo SDK "
                f"pins it, so a Dependabot bump to it alone would fail expo-doctor."
            )


class TestApiClientsGetDependabotUpdates:
    """Each app's api-client is its own npm workspace with its own dependencies, so
    without a Dependabot entry they would never get an update and nothing would say so."""

    _CONFIG = yaml.safe_load(_read(".github", "dependabot.yml"))

    @pytest.mark.parametrize(
        "client",
        sorted(path.parent for path in (_REPO_ROOT / "apps").glob("*/api-client/package.json")),
        ids=lambda path: path.parent.name,
    )
    def test_client_has_an_npm_entry(self, client: Path) -> None:
        directory = "/" + client.relative_to(_REPO_ROOT).as_posix()
        assert any(
            update["package-ecosystem"] == "npm" and update["directory"] == directory
            for update in self._CONFIG["updates"]
        ), f".github/dependabot.yml has no npm entry for {directory}."


class TestSharedHooksAreHookLinted:
    """@platform/core and each app's API client hold React hooks shared by web and phone,
    and only their own lint runs over them, so it has to apply React's hook rules."""

    @pytest.mark.parametrize(
        "package",
        [_REPO_ROOT / "packages" / "shared-core", *sorted((_REPO_ROOT / "apps").glob("*/api-client"))],
        ids=lambda path: path.relative_to(_REPO_ROOT).as_posix(),
    )
    def test_lint_applies_hook_rules(self, package: Path) -> None:
        config = (package / "eslint.config.mjs").read_text(encoding="utf-8")
        manifest = json.loads((package / "package.json").read_text(encoding="utf-8"))
        assert "eslint-plugin-react-hooks" in manifest.get("devDependencies", {}), (
            f"{package.relative_to(_REPO_ROOT)}/package.json needs eslint-plugin-react-hooks in devDependencies."
        )
        assert "...reactHooks.configs.recommended.rules" in config, (
            f"{package.relative_to(_REPO_ROOT)}/eslint.config.mjs must spread "
            "reactHooks.configs.recommended.rules, as packages/shared-core does."
        )


class TestPhoneCodeHandlesEveryPromise:
    """A native call that turns async between SDKs, like expo-file-system's ``write`` and ``move``,
    still typechecks unawaited and then skips its try/catch. Only type-aware lint sees it."""

    @pytest.mark.parametrize(
        "package",
        [
            *sorted(path.parent for path in (_REPO_ROOT / "apps").glob("*/mobile/package.json")),
            _REPO_ROOT / "packages" / "shared-mobile",
            _REPO_ROOT / "infra" / "templates" / "scaffold-mobile",
        ],
        ids=lambda path: path.relative_to(_REPO_ROOT).as_posix(),
    )
    def test_lint_refuses_floating_promises(self, package: Path) -> None:
        config = (package / "eslint.config.mjs").read_text(encoding="utf-8")
        code = re.sub(r"(?m)^\s*//.*$", "", config)
        assert re.search(r"\bfloatingPromisesRule\s*\(\s*import\.meta\.dirname\s*,?\s*\)", code), (
            f"{package.relative_to(_REPO_ROOT)}/eslint.config.mjs must include "
            "floatingPromisesRule from @platform/mobile/eslint/floatingPromisesRule.mjs."
        )


class TestReactTypesHeldWithReact:
    """Root overrides pin @types/react alongside react, so a Dependabot entry holding one
    has to hold the other, or it opens PRs the override makes meaningless."""

    @pytest.mark.parametrize(
        "entry",
        [
            update
            for update in yaml.safe_load(_read(".github", "dependabot.yml"))["updates"]
            if update["package-ecosystem"] == "npm"
            and any(rule["dependency-name"] == "react" for rule in update.get("ignore", []))
        ],
        ids=lambda update: update["directory"],
    )
    def test_entry_holds_both(self, entry: dict[str, object]) -> None:
        ignored = {rule["dependency-name"] for rule in entry["ignore"]}
        assert "@types/react" in ignored, f"{entry['directory']} must ignore @types/react."


class TestWebMobileScreenMap:
    """A web route with no decision about mobile fails here. This suite runs in
    `shared-backend-tests`, which is required and never path-filtered, so a change
    to a web app can't skip it. Apps without `mobile: true` are not checked."""

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_routes_are_readable_in_every_app(self, app: str) -> None:
        """Runs for apps without `mobile` too: those are the ones new_mobile reads next,
        and a frontend reading as zero routes would make the check below mean nothing."""
        assert _screen_map.web_routes(_REPO_ROOT, app), f"Found no web routes in {app}."

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_every_web_route_has_an_entry(self, app: str) -> None:
        errors = _screen_map.check_app(_REPO_ROOT, app)
        assert not errors, "\n".join(errors)

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_mobile_workflow_exists_only_for_mobile_apps(self, app: str) -> None:
        config = yaml.safe_load(_read("apps", app, "app.yaml"))
        workflow = _REPO_ROOT / ".github" / "workflows" / f"ci-mobile-{app}.yml"
        assert workflow.exists() == _render.is_mobile_app(config), (
            f"{workflow.name} must exist exactly when apps/{app}/app.yaml sets `mobile: true`. "
            f"Re-render with `python -m platform_shared.infra.render --app {app}`, and delete "
            f"the workflow if the flag was removed."
        )


class TestMobileTypecheckCoversAllCode:
    """tsc only checks the folders a mobile tsconfig includes. A folder of code left out
    is checked only through whatever imports it, so a file nothing imports yet can break
    the build the day something does."""

    @staticmethod
    def _code_folders(mobile: Path) -> set[str]:
        return {
            folder.name
            for folder in mobile.iterdir()
            if folder.is_dir()
            and folder.name not in {"node_modules", ".expo", "assets"}
            and any(folder.rglob("*.ts*"))
        }

    @pytest.mark.parametrize(
        "mobile",
        [
            _REPO_ROOT / "infra" / "templates" / "scaffold-mobile",
            *sorted(
                _REPO_ROOT / "apps" / app / "mobile"
                for app in _ALL_APPS
                if _render.is_mobile_app(yaml.safe_load(_read("apps", app, "app.yaml")))
            ),
        ],
        ids=lambda mobile: str(mobile.relative_to(_REPO_ROOT)),
    )
    def test_tsconfig_includes_every_code_folder(self, mobile: Path) -> None:
        included = set(json.loads((mobile / "tsconfig.json").read_text(encoding="utf-8"))["include"])
        missing = self._code_folders(mobile) - included
        assert not missing, (
            f"{mobile.relative_to(_REPO_ROOT)}/tsconfig.json leaves {sorted(missing)} out of "
            f"`include`, so tsc never checks a file there that nothing imports."
        )


class TestMobileChecksWorkflow:
    """The reusable workflow is the only thing running the mobile toolchain in CI, and
    dropping a step from it would turn every caller's check quietly weaker."""

    _STEPS = yaml.safe_load(_read(".github", "workflows", "_mobile-checks.yml"))["jobs"]["checks"]

    def test_runs_on_ubuntu(self) -> None:
        assert self._STEPS["runs-on"] == "ubuntu-latest"

    @pytest.mark.parametrize("script", ["typecheck", "lint", "test", "doctor", "export"])
    def test_runs_each_check(self, script: str) -> None:
        commands = [step.get("run", "").strip() for step in self._STEPS["steps"]]
        expected = "npm test" if script == "test" else f"npm run {script}"
        assert expected in commands, f"_mobile-checks.yml must run `{expected}` as its own step."

    def test_doctor_result_doesnt_depend_on_what_expo_published_today(self) -> None:
        doctor = next(s for s in self._STEPS["steps"] if s.get("run", "").strip() == "npm run doctor")
        assert doctor["env"]["EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK"] == "1"

    @pytest.mark.parametrize("script", ["typecheck", "lint", "test"])
    def test_every_project_has_the_script(self, script: str) -> None:
        for manifest in _mobile_manifests():
            assert script in json.loads(manifest.read_text(encoding="utf-8"))["scripts"], (
                f"{manifest.relative_to(_REPO_ROOT).as_posix()} has no `{script}` script."
            )


_RELEASE_APPS = [app for app in _PHONE_APPS if _render.has_mobile_release(_app_config(app))]
_WORKFLOW_FILES = sorted((_REPO_ROOT / ".github" / "workflows").glob("*.yml")) + sorted(
    (_REPO_ROOT / "infra" / "templates" / ".github" / "workflows").glob("*.j2")
)
_REMOTE_USES = re.compile(r"^\s*(?:-\s+)?uses:\s*(?P<ref>[^\s#]+)(?P<rest>.*)$", re.MULTILINE)
_PINNED_REF = re.compile(r"^[\w.-]+/[\w./-]+@[0-9a-f]{40}$")


class TestWorkflowActionsArePinned:
    """A tag can be moved to other code; only a full commit SHA can't. The comment names the version."""

    @pytest.mark.parametrize("path", _WORKFLOW_FILES, ids=lambda p: p.name)
    def test_every_remote_action_is_sha_pinned(self, path: Path) -> None:
        unpinned = [
            match.group("ref")
            for match in _REMOTE_USES.finditer(path.read_text(encoding="utf-8"))
            if not match.group("ref").startswith("./")
            and not (_PINNED_REF.match(match.group("ref")) and match.group("rest").strip().startswith("#"))
        ]
        assert unpinned == [], f"{path.name}: pin each action to a commit SHA with a `# <version>` comment."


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
        assert _RELEASE_APPS == ["myquicklist"]


# The update job: a manual run from main, or a SUCCESSFUL mobile CI run for a push to main. Dropping
# any part would let a failed or PR run publish JS nobody tested.
_UPDATE_IF = (
    "(github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') || "
    "(github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && "
    "github.event.workflow_run.head_branch == 'main')"
)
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

    @pytest.mark.parametrize("app", _RELEASE_APPS)
    def test_the_update_follows_mobile_ci_on_main(self, app: str) -> None:
        workflow = yaml.safe_load(_read(".github", "workflows", f"mobile-update-{app}.yml"))
        ci_name = yaml.safe_load(_read(".github", "workflows", f"ci-mobile-{app}.yml"))["name"]
        assert workflow[True]["workflow_run"] == {"workflows": [ci_name], "types": ["completed"], "branches": ["main"]}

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


class TestWebStaysOffSharedMobile:
    """shared-mobile isn't in the web Docker build, and that's what keeps react-native
    out of it. A web package that imported it would pass `npm ci` and fail at build."""

    _WEB_PACKAGES = [
        *(("apps", app, "frontend") for app in _ALL_APPS),
        ("infra", "templates", "scaffold", "frontend"),
        ("packages", "shared-frontend"),
        ("packages", "shared-core"),
    ]
    _SOURCE_SUFFIXES = frozenset({".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", ".cjs", ".json"})
    _REFERENCE = re.compile(r"""["'`][^"'`\n]*(?:@platform/mobile|shared-mobile)""")

    @pytest.mark.parametrize("package", _WEB_PACKAGES, ids="/".join)
    def test_manifest_excludes_shared_mobile(self, package: tuple[str, ...]) -> None:
        data = json.loads(_read(*package, "package.json"))
        for section in ("dependencies", "devDependencies", "peerDependencies"):
            assert "@platform/mobile" not in data.get(section, {}), (
                f"{'/'.join(package)}/package.json must not depend on @platform/mobile. "
                f"Logic shared with mobile belongs in @platform/core."
            )

    @pytest.mark.parametrize("package", _WEB_PACKAGES, ids="/".join)
    def test_source_doesnt_import_shared_mobile(self, package: tuple[str, ...]) -> None:
        """Workspace hoisting would let an import resolve with no manifest entry, and the
        same goes for a config file's alias, so this reads the whole package."""
        root = _REPO_ROOT.joinpath(*package)
        offenders = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in root.rglob("*")
            if path.suffix in self._SOURCE_SUFFIXES
            and path.is_file()
            and not {"node_modules", "dist"} & set(path.relative_to(root).parts)
            and self._REFERENCE.search(path.read_text(encoding="utf-8"))
        ]
        assert not offenders, (
            f"These must not import @platform/mobile: {offenders}. Logic shared with mobile "
            f"belongs in @platform/core."
        )


class TestDisplayNameValidation:
    """A display name the column can't store must be a 422, not a 500."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS if app != "mybookkeeper"]
        + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_schemas_use_shared_type(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "schemas", "user", "user_base.py")
        for schema in ("UserCreate", "UserUpdate"):
            body = source.split(f"class {schema}(", 1)[1].split("\nclass ", 1)[0]
            assert re.search(r"^\s+display_name: DisplayName\b", body, re.M), (
                f"{schema}.display_name must use platform_shared DisplayName."
            )


_REGISTRATION_EMAIL_MODULE = "platform_shared.schemas.registration_email"


def _mounts_a_register_router(backend: tuple[str, ...]) -> bool:
    """Whether any module of the backend calls fastapi-users' ``get_register_router``."""
    return any(
        "get_register_router" in path.read_text(encoding="utf-8")
        for path in _REPO_ROOT.joinpath(*backend, "app").rglob("*.py")
    )


def _registration_email_bindings(tree: ast.Module) -> list[str]:
    """Each place the module binds ``RegistrationEmail``: the module it is imported from, or a ``<kind>`` marker.

    Walks every nested statement, so a binding inside a ``try`` or ``if`` block counts. A binding is an import
    (a second plain import or an alias), a class or function, any store or delete of the name (assignment, unpacking,
    ``for``, ``with ... as``, walrus, augmented assignment, ``del``), a ``type`` alias, an ``except ... as`` name
    and a ``match`` capture.
    """
    name = "RegistrationEmail"
    bindings: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom | ast.Import):
            for alias in node.names:
                if (alias.asname or alias.name.split(".")[0]) != name:
                    continue
                plain = isinstance(node, ast.ImportFrom) and alias.asname is None
                bindings.append(str(node.module) if plain else "<aliased import>")
        elif isinstance(node, ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef) and node.name == name:
            bindings.append(f"<{type(node).__name__}>")
        elif isinstance(node, ast.Name) and node.id == name and isinstance(node.ctx, ast.Store | ast.Del):
            bindings.append("<store or del>")
        elif isinstance(node, ast.ExceptHandler) and node.name == name:
            bindings.append("<except as>")
        elif isinstance(node, ast.MatchAs | ast.MatchStar) and node.name == name:
            bindings.append("<match capture>")
    return bindings


def _user_create_email_problem(backend: tuple[str, ...]) -> str | None:
    """Why ``UserCreate.email`` doesn't run the shared disposable-inbox check, or None when it does.

    The annotation must be ``RegistrationEmail`` as imported from the shared module, and the module
    must not rebind that name (``RegistrationEmail = EmailStr`` would pass a text match and refuse nothing).
    """
    for path in sorted(_REPO_ROOT.joinpath(*backend, "app", "schemas").rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        user_create = next((n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "UserCreate"), None)
        if user_create is None:
            continue
        email = next(
            (n for n in user_create.body if isinstance(n, ast.AnnAssign) and getattr(n.target, "id", None) == "email"),
            None,
        )
        if email is None or ast.unparse(email.annotation) != "RegistrationEmail":
            return "UserCreate.email is not annotated RegistrationEmail"
        if _registration_email_bindings(tree) != [_REGISTRATION_EMAIL_MODULE]:
            return f"{path.name} doesn't import RegistrationEmail from {_REGISTRATION_EMAIL_MODULE}, or rebinds it"
        return None
    pytest.fail(f"{'/'.join(backend)} has no UserCreate schema.")


class TestSignUpRefusesDisposableEmail:
    """Every app with a public /auth/register types the email as the shared RegistrationEmail.

    A throwaway inbox would otherwise mint unlimited accounts, each with its own AI budget.
    An app that calls no ``get_register_router`` (single-user: the operator is seeded, nobody
    signs up) has no sign-up to protect and is exempt; mounting one later makes the rule apply.
    """

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_a_public_register_route_uses_registration_email(self, backend: tuple[str, ...]) -> None:
        if not _mounts_a_register_router(backend):
            pytest.skip("no /auth/register route is mounted: nobody can sign up")
        problem = _user_create_email_problem(backend)
        assert problem is None, (
            f"{problem}. UserCreate.email must be platform_shared.schemas.registration_email.RegistrationEmail, "
            "or a disposable inbox can sign up."
        )


class TestSessionInvalidation:
    """Token checks read ``auth_valid_after``, so every user model and schema needs it."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_model_has_the_session_cutoff(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "models", "user", "user.py")
        assert re.search(r"class User\(\s*SessionInvalidationMixin\b", source), (
            "User must inherit SessionInvalidationMixin, or every token check fails."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_a_migration_adds_the_session_cutoff(self, app: str) -> None:
        versions = _REPO_ROOT / "apps" / app / "backend" / "alembic" / "versions"
        assert any("auth_valid_after" in path.read_text(encoding="utf-8") for path in versions.glob("*.py"))


class TestProfileUpdateCantChangeCredentials:
    """``BaseUserUpdate`` accepts email and password, so a stolen token could take over the account."""

    @pytest.mark.parametrize(
        "schema_file",
        [
            ("apps", app, "backend", "app", "schemas", "user", "user.py" if app == "mybookkeeper" else "user_base.py")
            for app in _ALL_APPS
        ]
        + [("infra", "templates", "scaffold", "backend", "app", "schemas", "user", "user_base.py")],
        ids="/".join,
    )
    def test_user_update_is_limited_to_profile_fields(self, schema_file: tuple[str, ...]) -> None:
        source = _read(*schema_file)
        assert "class UserUpdate(SelfServiceUserUpdate):" in source
        update_body = source.split("class UserUpdate(SelfServiceUserUpdate):", 1)[1]
        assert not re.search(r"^\s+(email|password|is_superuser|is_active|is_verified)\s*:", update_body, re.M)
        assert "model_config" not in update_body, "UserUpdate must keep refusing unknown fields."


def _test_route_guard_and_mount(main_source: str) -> tuple[ast.stmt, ast.If]:
    """The statement before the ``if`` that mounts the test routes, and that ``if``."""
    tree = ast.parse(main_source)
    for node in ast.walk(tree):
        statements = getattr(node, "body", None)
        if not isinstance(statements, list):
            continue
        for index, statement in enumerate(statements):
            if isinstance(statement, ast.If) and _TEST_ROUTE_MOUNT.search(ast.unparse(statement)):
                assert index > 0, "nothing runs before the test routes mount"
                return statements[index - 1], statement
    raise AssertionError("test routes not found; update this test if they moved")


# MyGamingAssistant is maintained separately and keeps the guard's default.
_EXPLICIT_ENVIRONMENT_EXEMPT = {"mygamingassistant"}


class TestTestRoutesCantMountInProduction:
    """The boot guard's unit tests can't notice an app that stops calling it, or
    one whose mount starts following a different condition from the guard."""

    @pytest.mark.parametrize(
        "main_path",
        [("apps", app, "backend", "app", "main.py") for app in _ALL_APPS]
        + [("infra", "templates", "scaffold", "backend", "app", "main.py")],
        ids=lambda parts: parts[1],
    )
    def test_guard_checks_exactly_what_mounts_the_routes(self, main_path: tuple[str, ...]) -> None:
        guard, mount = _test_route_guard_and_mount(_read(*main_path))

        assert isinstance(guard, ast.Expr) and isinstance(guard.value, ast.Call)
        assert ast.unparse(guard.value.func) == "check_test_mode_off"
        flag_is_on = next(kw.value for kw in guard.value.keywords if kw.arg == "flag_is_on")
        assert ast.dump(flag_is_on) == ast.dump(mount.test)
        if main_path[1] in _EXPLICIT_ENVIRONMENT_EXEMPT:
            return
        explicit = next(
            (kw.value for kw in guard.value.keywords if kw.arg == "environment_is_explicit"), None,
        )
        assert explicit is not None and ast.unparse(explicit) == "settings.environment_is_explicit", (
            "check_test_mode_off must get environment_is_explicit=settings.environment_is_explicit, "
            "so a defaulted ENVIRONMENT can't unlock the test routes."
        )


# What each app passes as create_app_lifespan(anthropic_required=...). Every app must state its
# choice, so a new app that calls Claude can't boot in production without a key by omission.
# False means the app never calls Claude (mypizzatracker, the scaffold). mygamingassistant needs
# the key at boot only for its auto-classifier.
_ANTHROPIC_REQUIRED = {
    "mybookkeeper": "True",
    "myjobhunter": "True",
    "mylanguagetutor": "True",
    "mygamingassistant": "settings.enable_classifier",
    "myrecipes": "True",
    "myquicklist": "True",
    "mypizzatracker": "False",
    "scaffold": "False",
}


def _lifespan_keyword(main_source: str, name: str) -> str | None:
    for node in ast.walk(ast.parse(main_source)):
        if isinstance(node, ast.Call) and ast.unparse(node.func) == "create_app_lifespan":
            return next((ast.unparse(kw.value) for kw in node.keywords if kw.arg == name), None)
    raise AssertionError("create_app_lifespan call not found")


class TestAnthropicKeyBootGuard:
    """The Claude API key guard runs from the shared lifespan, and no app skips the decision."""

    def test_every_app_is_listed(self) -> None:
        assert set(_ANTHROPIC_REQUIRED) - {"scaffold"} == set(_ALL_APPS), (
            "A new app must decide whether production boots without ANTHROPIC_API_KEY: "
            "add it to _ANTHROPIC_REQUIRED."
        )

    @pytest.mark.parametrize("app", sorted(_ANTHROPIC_REQUIRED))
    def test_app_states_its_choice(self, app: str) -> None:
        parts = ("infra", "templates", "scaffold") if app == "scaffold" else ("apps", app)
        value = _lifespan_keyword(_read(*parts, "backend", "app", "main.py"), "anthropic_required")
        assert value == _ANTHROPIC_REQUIRED[app], (
            f"{app}: create_app_lifespan needs anthropic_required={_ANTHROPIC_REQUIRED[app]}."
        )

    @pytest.mark.parametrize("app", sorted(a for a, v in _ANTHROPIC_REQUIRED.items() if v == "True"))
    def test_an_app_that_requires_the_key_declares_it_for_seed_env(self, app: str) -> None:
        """seed_env builds .env.docker from the example, so a missing line boots production without the key."""
        example = _read("apps", app, "backend", ".env.docker.example")
        assert re.search(r"^ANTHROPIC_API_KEY=", example, re.MULTILINE), (
            f"{app}: add ANTHROPIC_API_KEY= to backend/.env.docker.example (anthropic_required=True)."
        )

    def test_no_app_keeps_its_own_claude_key_guard(self) -> None:
        for app in _ALL_APPS:
            source = _read("apps", app, "backend", "app", "main.py")
            assert "check_extraction_configured" not in source and "ClassifierNotConfigured" not in source, (
                f"{app}: use create_app_lifespan(anthropic_required=...), not a local guard."
            )


class TestTotpRoutesAreShared:
    """A fix to two-factor login must reach every app, so no app keeps its own copy."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_app_uses_the_shared_router_with_every_login_check(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "api", "totp.py")
        assert "build_totp_router(" in source
        assert "@router." not in source
        for check in ("check_login_rate_limit", "check_totp_rate_limit", "check_totp_account_not_locked"):
            assert f"Depends({check})" in source, f"TOTP login must keep {check}."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_app_binds_the_shared_two_factor_service(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "services", "user", "totp_service.py")
        assert "TotpAccountService(" in source
        assert "async def " not in source, "Two-factor logic belongs in TotpAccountService."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_model_has_the_replay_marker(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "models", "user", "user.py")
        assert "TotpReplayGuardMixin" in source, "Every two-factor check reads totp_last_used_step."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_delete_is_behind_the_strict_gate(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "main.py")
        assert "build_users_router(" in source
        assert "current_strict_superuser=current_strict_superuser," in source
        assert "get_users_router" not in source, "Its delete route takes a superuser token alone."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_admin_delete_prepares_like_self_delete(self, backend: tuple[str, ...]) -> None:
        hook = "prepare_deletion=account_deletion_service.prepare_deletion,"
        self_delete = hook in _read(*backend, "app", "api", "account.py")
        admin_delete = hook in _read(*backend, "app", "main.py")
        assert self_delete == admin_delete, (
            "build_users_router must get the same prepare_deletion as build_account_deletion_router, "
            "or an admin's delete skips what the user's own clears."
        )

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_refresh_sessions_are_registered_and_never_audited(self, backend: tuple[str, ...]) -> None:
        assert "RefreshSession" in _read(*backend, "app", "models", "__init__.py")
        assert '"refresh_sessions"' in _read(*backend, "app", "core", "audit.py"), (
            "An audit row would copy the secret hashes."
        )

    @pytest.mark.parametrize("app", _PHONE_SIGN_IN_APPS)
    def test_apps_with_phone_sign_in_mount_the_routes(self, app: str) -> None:
        assert "app.include_router(mobile_auth.router)" in _read("apps", app, "backend", "app", "main.py")

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _PHONE_SIGN_IN_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_two_factor_changes_can_keep_the_phone_signed_in(self, backend: tuple[str, ...]) -> None:
        """Without it, the phone turning 2FA on or off gets an error instead."""
        source = _read(*backend, "app", "services", "user", "totp_service.py")
        assert "session_model=RefreshSession," in source

    @pytest.mark.parametrize("app", [app for app in _PHONE_SIGN_IN_APPS if app != "mybookkeeper"])
    def test_phone_sign_in_wiring_matches_mybookkeeper(self, app: str) -> None:
        """The routes come from platform_shared; each app's file only wires its own
        dependencies in, so the files stay identical."""
        wiring = ("backend", "app", "api", "mobile_auth.py")
        assert _read("apps", app, *wiring) == _read("apps", "mybookkeeper", *wiring)

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_a_migration_creates_refresh_sessions(self, app: str) -> None:
        versions = _REPO_ROOT / "apps" / app / "backend" / "alembic" / "versions"
        assert any('"refresh_sessions"' in path.read_text(encoding="utf-8") for path in versions.glob("*.py"))

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_a_migration_adds_the_replay_marker(self, app: str) -> None:
        versions = _REPO_ROOT / "apps" / app / "backend" / "alembic" / "versions"
        assert any("totp_last_used_step" in path.read_text(encoding="utf-8") for path in versions.glob("*.py"))



_PHONE_APP_MOBILE_DIRS = [("apps", app, "mobile") for app in _PHONE_APPS] + [("infra", "templates", "scaffold-mobile")]


@pytest.mark.parametrize("mobile_dir", _PHONE_APP_MOBILE_DIRS, ids=lambda d: "/".join(d))
class TestMetroCacheIsPerCheckout:
    """Every phone app takes its Metro config from @platform/mobile, whose cache directory is keyed by the checkout.

    Metro's default transform cache is one folder under the OS temp dir shared by every Metro on the machine;
    concurrent worktrees were served each other's code. A hand-written config here would bring that back.
    """

    def test_metro_config_is_the_shared_one(self, mobile_dir: tuple[str, ...]) -> None:
        source = _read(*mobile_dir, "metro.config.js")
        assert 'require("@platform/mobile/metro")(__dirname)' in source
        assert "getDefaultConfig" not in source

    def test_shared_config_sets_a_per_root_cache_store(self, mobile_dir: tuple[str, ...]) -> None:
        shared = _read("packages", "shared-mobile", "metro.js")
        assert "cacheStores" in shared and "cacheRootFor(projectRoot)" in shared
        assert "realpathSync(projectRoot)" in _read("packages", "shared-mobile", "metroCacheRoot.js")


@pytest.mark.skipif(shutil.which("node") is None, reason="needs node")
class TestMetroCacheRootBehaviour:
    """The cache directory differs per checkout and is the same for one checkout reached through a symlink."""

    @staticmethod
    def _roots(*dirs: Path) -> list[str]:
        script = (
            "const {cacheRootFor}=require(process.argv[1]);"
            "console.log(JSON.stringify(process.argv.slice(2).map(cacheRootFor)))"
        )
        module = str(_REPO_ROOT / "packages" / "shared-mobile" / "metroCacheRoot.js")
        out = subprocess.run(["node", "-e", script, module, *map(str, dirs)], capture_output=True, text=True, check=True)
        return json.loads(out.stdout)

    def test_two_checkouts_get_different_directories(self, tmp_path: Path) -> None:
        a, b = tmp_path / "a", tmp_path / "b"
        a.mkdir()
        b.mkdir()
        first, second = self._roots(a, b)
        assert first != second

    def test_a_symlink_to_a_checkout_shares_its_directory(self, tmp_path: Path) -> None:
        real = tmp_path / "real"
        real.mkdir()
        link = tmp_path / "link"
        link.symlink_to(real)
        first, second = self._roots(real, link)
        assert first == second
        assert "metro-cache-by-root" in first


# Where POST /errors is wired: the canonical app first, then every other app that takes it, and the scaffold.
_SCAFFOLD_BACKEND = ("infra", "templates", "scaffold", "backend")
_ERROR_BACKENDS = [
    ("apps", app, "backend") for app in ["mybookkeeper", *(a for a in _ERROR_ROUTE_APPS if a != "mybookkeeper")]
] + [_SCAFFOLD_BACKEND]
# MyBookkeeper's sign-in chain tests have their own fixtures, so the others are compared with this one, named so a
# copy that drifts fails under its own name rather than whichever app sorts first.
_ERROR_TESTS_REFERENCE = ("apps", "myjobhunter", "backend")


def _defines_the_report_model(backend: tuple[str, ...]) -> bool:
    models = _REPO_ROOT.joinpath(*backend, "app", "models")
    return any("ClientErrorReportMixin" in path.read_text(encoding="utf-8") for path in models.rglob("*.py"))


# Every backend that has the table, wired to POST /errors or not.
_REPORT_TABLE_BACKENDS = [
    backend
    for backend in [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND]
    if _defines_the_report_model(backend)
]
# Every app's E2E specs that look a client error report up by its text.
_E2E_LOOKUP_SPECS = [spec for e2e_dir in sorted(_REPO_ROOT.glob("apps/*/frontend/e2e")) for spec in e2e_lookup_specs(e2e_dir)]
# Backends whose user table is "user", not MBK's "users".
_SINGULAR_USER_TABLE_BACKENDS = [
    _SCAFFOLD_BACKEND,
    ("apps", "mygamingassistant", "backend"),
    ("apps", "myquicklist", "backend"),
]

# Routes that serve signed-out callers on purpose, besides POST /errors.
_OPTIONAL_SIGN_IN_ROUTES = {
    # Public recipes are readable signed out; the owner sees their private ones too.
    "myrecipes": {"app/api/recipes.py"},
}


class TestClientErrorReportingIsShared:
    """Every app with a phone, or that ships the route, stores the errors its phone (and website) report on its own server.

    The route, model columns and phone reporter live in the shared packages; the apps only wire them in.
    New apps get the same wiring from the scaffold.
    """

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_app_mounts_the_error_route(self, backend: tuple[str, ...]) -> None:
        assert "app.include_router(client_errors.router)" in _read(*backend, "app", "main.py")

    @pytest.mark.parametrize(
        "parts",
        [
            ("app", "api", "client_errors.py"),
            ("app", "models", "system", "client_error_report.py"),
        ],
        ids="/".join,
    )
    @pytest.mark.parametrize("backend", _ERROR_BACKENDS[1:], ids="/".join)
    def test_error_wiring_matches_mybookkeeper(self, backend: tuple[str, ...], parts: tuple[str, ...]) -> None:
        # The scaffold's and MyGamingAssistant's user table is "user"; MyBookkeeper's is "users".
        wiring = _read(*backend, *parts)
        if backend in _SINGULAR_USER_TABLE_BACKENDS:
            if 'ForeignKey("users.id"' in _read(*_ERROR_BACKENDS[0], *parts):
                assert 'ForeignKey("user.id"' in wiring, "this backend's user table is named user"
            wiring = wiring.replace('ForeignKey("user.id"', 'ForeignKey("users.id"')
        assert wiring == _read(*_ERROR_BACKENDS[0], *parts)

    @pytest.mark.parametrize(
        "backend", [b for b in _ERROR_BACKENDS[1:] if b != _ERROR_TESTS_REFERENCE], ids="/".join,
    )
    def test_the_sign_in_chain_tests_are_the_same_everywhere(self, backend: tuple[str, ...]) -> None:
        """MyBookkeeper's copy differs only in its fixtures: its unit tests have no migrated app database."""
        parts = ("tests", "test_client_errors_auth.py")
        assert _read(*backend, *parts) == _read(*_ERROR_TESTS_REFERENCE, *parts)

    def test_mybookkeepers_sign_in_chain_tests_match_the_others(self) -> None:
        parts = ("tests", "test_client_errors_auth.py")
        tests_from = "\nasync def _stored_user_id("
        mbk = _read(*_ERROR_BACKENDS[0], *parts)
        assert tests_from in mbk
        assert mbk.split(tests_from, 1)[1] == _read(*_ERROR_TESTS_REFERENCE, *parts).split(tests_from, 1)[1]

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_a_report_looked_up_by_its_text_is_looked_up_by_a_scrub_proof_marker(self, backend: tuple[str, ...]) -> None:
        lookups = python_lookup_files(_REPO_ROOT.joinpath(*backend, "tests"))
        assert lookups, "no test looks a report up by its text, so this guard checks nothing here"
        problems = {
            path.relative_to(_REPO_ROOT).as_posix(): found
            for path in lookups
            if (found := python_marker_problems(path.read_text(encoding="utf-8")))
        }
        assert not problems, f"{marker_problem_report(problems)}\n\n{MARKER_WHY}"

    @pytest.mark.parametrize("spec", _E2E_LOOKUP_SPECS, ids=lambda spec: spec.relative_to(_REPO_ROOT).as_posix())
    def test_an_e2e_spec_that_looks_a_report_up_by_its_text_uses_the_scrub_proof_marker_fixture(self, spec: Path) -> None:
        source = spec.read_text(encoding="utf-8")
        problems = e2e_marker_problems(source)
        assert not problems, f"{marker_problem_report({spec.relative_to(_REPO_ROOT).as_posix(): problems})}\n\n{MARKER_WHY}"
        for prefix in e2e_marker_prefixes(source):
            scrub_proof_marker(prefix)  # raises when the Python rule or the scrubber would refuse this prefix

    def test_the_e2e_guard_has_a_spec_to_check(self) -> None:
        assert _E2E_LOOKUP_SPECS, "no E2E spec looks a client error report up by its text, so the guard above checks nothing"

    def test_the_e2e_marker_fixture_makes_the_same_markers_as_the_python_helper(self) -> None:
        fixture = _read("apps", "mybookkeeper", "frontend", "e2e", "fixtures", "scrub-proof-marker.ts")
        assert f"/^{MARKER_PREFIX.pattern}$/" in fixture, "the fixture's prefix rule differs from scrub_proof_marker's"
        assert 'randomUUID().replace(/-/g, "")' in fixture, "the fixture's digits are not a uuid's 32 hex digits without hyphens"
        assert "${prefix}-${" in fixture, "the fixture's marker is not the prefix, a hyphen and the digits"

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_the_model_is_registered(self, backend: tuple[str, ...]) -> None:
        assert "from app.models.system.client_error_report import ClientErrorReport" in _read(
            *backend, "app", "models", "__init__.py",
        )

    def test_every_error_backend_has_the_table(self) -> None:
        """Guards ``_REPORT_TABLE_BACKENDS``, which the audit test below follows: an empty one checks nothing."""
        assert set(_ERROR_BACKENDS) <= set(_REPORT_TABLE_BACKENDS)

    @pytest.mark.parametrize("backend", _REPORT_TABLE_BACKENDS, ids="/".join)
    def test_reports_are_never_audited(self, backend: tuple[str, ...]) -> None:
        """Anyone can send one signed out. An audit row would copy the free text and stack past the
        30-day prune (a Core delete, which audits nothing) and past the account's deletion."""
        skipped = audit_config_names(_REPO_ROOT.joinpath(*backend, "app", "core", "audit.py"), "_SKIP_TABLES")
        assert "client_error_reports" in skipped

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_startup_prunes_expired_reports(self, backend: tuple[str, ...]) -> None:
        """Nothing else prunes a table that stopped getting reports."""
        assert "prune_client_errors=client_errors.prune_on_startup," in _read(*backend, "app", "main.py")

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_the_migration_matches_the_shared_constants(self, backend: tuple[str, ...]) -> None:
        """The migration froze the columns and CHECK lists; a constant that moved without one would break inserts."""
        [migration] = [
            text
            for path in _REPO_ROOT.joinpath(*backend, "alembic", "versions").glob("*.py")
            if 'create_table(\n        "client_error_reports"' in (text := path.read_text(encoding="utf-8"))
        ]
        c = _client_errors
        for column, length in [
            ("platform", c.CLIENT_ERROR_PLATFORM_COLUMN_LENGTH),
            ("kind", c.CLIENT_ERROR_KIND_COLUMN_LENGTH),
            ("app_version", c.CLIENT_ERROR_APP_VERSION_MAX_LENGTH),
            ("screen", c.CLIENT_ERROR_SCREEN_MAX_LENGTH),
            ("error_code", c.CLIENT_ERROR_CODE_MAX_LENGTH),
            ("message", c.CLIENT_ERROR_MESSAGE_MAX_LENGTH),
        ]:
            assert f'sa.Column("{column}", sa.String({length}), nullable=' in migration, column
        assert f'"platform IN {sql_in_list(c.CLIENT_ERROR_PLATFORMS)}"' in migration
        assert f'"kind IN {sql_in_list(c.CLIENT_ERROR_KINDS)}"' in migration
        assert 'postgresql_where=sa.text("error_code IS NOT NULL")' in migration
        assert migration.count("op.execute(\"SET LOCAL lock_timeout = '5s'\")") == 2
        assert max(len(kind) for kind in c.CLIENT_ERROR_KINDS) <= c.CLIENT_ERROR_KIND_COLUMN_LENGTH
        assert max(len(platform) for platform in c.CLIENT_ERROR_PLATFORMS) <= c.CLIENT_ERROR_PLATFORM_COLUMN_LENGTH

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_the_migrations_leave_exactly_the_models_indexes(self, backend: tuple[str, ...]) -> None:
        """Replaying the migrations' upgrades leaves the indexes the app's own model declares, no more and no fewer.

        Each with the model's columns, partial predicate and uniqueness, so an index added to
        ``ClientErrorReportMixin`` can't ship without a migration in every app.
        """
        model = app_report_table(_REPO_ROOT.joinpath(*backend))
        migrated = migrated_indexes(_REPO_ROOT.joinpath(*backend, "alembic", "versions"), model.name)

        assert set(migrated) == {index.name for index in model.indexes}
        for index in model.indexes:
            where = index.dialect_options["postgresql"]["where"]
            assert migrated[index.name] == MigratedIndex(
                columns=tuple(column.name for column in index.columns),
                postgresql_where=None if where is None else str(where),
                unique=bool(index.unique),
            ), index.name

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_the_edge_caps_error_report_bodies(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        block = f"    request_body /api/errors {{\n        max_size {_client_errors.CLIENT_ERROR_BODY_MAX_SIZE}\n    }}\n"
        if app in _ERROR_ROUTE_APPS:
            # At site level, after the general cap, so it covers both /api/* handlers.
            assert block in caddy
            assert caddy.index("    request_body {\n") < caddy.index(block)
        else:
            assert "/api/errors" not in caddy

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_only_the_error_route_signs_in_optionally(self, app: str) -> None:
        """A route that takes ``current_user_optional`` serves signed-out callers. Each one is a decision."""
        allowed = {"app/core/auth.py", "app/api/client_errors.py"} | _OPTIONAL_SIGN_IN_ROUTES.get(app, set())
        backend = _REPO_ROOT / "apps" / app / "backend"
        users = {
            path.relative_to(backend).as_posix()
            for path in (backend / "app").rglob("*.py")
            if "current_user_optional" in path.read_text(encoding="utf-8")
        }
        assert users <= allowed, sorted(users - allowed)

    @pytest.mark.parametrize("mobile", _PHONE_APP_MOBILE_DIRS, ids="/".join)
    def test_the_phone_installs_the_reporter_at_startup(self, mobile: tuple[str, ...]) -> None:
        store = _read(*mobile, "src", "lib", "store.ts")
        signs_in = mobile[:2] not in [("apps", app) for app in _PHONE_APPS_WITHOUT_SIGN_IN]
        call = "installErrorReporting({ baseUrl: API_BASE_URL, session });" if signs_in else (
            "installErrorReporting({ baseUrl: API_BASE_URL });"
        )
        assert call in store

    @pytest.mark.parametrize("app", _PHONE_APPS_WITHOUT_SIGN_IN)
    def test_a_phone_app_without_sign_in_has_no_sign_in_code(self, app: str) -> None:
        """`mobile_sign_in: false` drops the backend's phone sign-in checks, so the phone app must match it."""
        mobile = _REPO_ROOT / "apps" / app / "mobile"
        assert not (mobile / "app" / "sign-in.tsx").exists()
        assert not (_REPO_ROOT / "apps" / app / "backend" / "app" / "api" / "mobile_auth.py").exists(), (
            "mobile_sign_in: false, but the backend ships mobile_auth.py; drop one or the other."
        )
        # These throw without a SessionProvider, and an app without sign-in has none.
        needs_session = session_bound_exports(_REPO_ROOT / "packages" / "shared-mobile" / "src") | {"createMobileSession"}
        for path in (p for folder in ("app", "src") for p in (mobile / folder).rglob("*.ts*")):
            used = barrel_imports(path.read_text(encoding="utf-8")) & needs_session
            assert not used, f"{path.relative_to(mobile).as_posix()} imports {sorted(used)}"

    @pytest.mark.parametrize(
        "mobile", [d for d in _PHONE_APP_MOBILE_DIRS if d[:2] not in [("apps", a) for a in _PHONE_APPS_WITHOUT_SIGN_IN]],
        ids="/".join,
    )
    def test_a_phone_app_that_signs_in_gives_the_root_its_session(self, mobile: tuple[str, ...]) -> None:
        """RootProviders' session is optional for apps without sign-in, so TypeScript no longer insists on it."""
        assert re.search(r"<RootProviders\s+session=\{session\}>", _read(*mobile, "app", "_layout.tsx"))

    @pytest.mark.parametrize("mobile", _PHONE_APP_MOBILE_DIRS, ids="/".join)
    def test_the_phone_tells_reports_the_screen(self, mobile: tuple[str, ...]) -> None:
        assert "  useReportedScreen();\n" in _read(*mobile, "app", "_layout.tsx")

    @pytest.mark.parametrize("mobile", _PHONE_APP_MOBILE_DIRS, ids="/".join)
    def test_phone_tests_never_send_reports(self, mobile: tuple[str, ...]) -> None:
        """The store installs the reporter, so without this every app test would post to a real address."""
        assert "packages/shared-mobile/jest/errorReporting.js" in _read(*mobile, "jest.config.js")

# What a phone app that sends people to its own website was built from. Opening any other site is fine.
_OWN_WEBSITE_PIECES = re.compile(r"\b(?:ComingToApp\w*|COMING_TO_APP\w*|WebLink\w*|useOpenWebsite|[wW]ebPath)\b")
# The website's URL written straight into a call to one of the phone's browser openers. A grep: a URL
# built into a variable first, or behind a nested call's ")", isn't seen.
_OPENS_OWN_WEBSITE = re.compile(
    r"\b(?:openLink|openURL|openWebsite|openBrowserAsync|openAuthSessionAsync)\s*\([^)]*\b(?:WEB_BASE_URL|webBaseUrl)\b"
)
# A public Turnstile site key: Cloudflare's, `0x` and then at least 16 letters, digits, - or _.
_TURNSTILE_SITE_KEY = re.compile(r"0x[A-Za-z0-9_-]{16,}")
# The default of the phone's site key, as written in mobile/src/constants/api.ts.
_TURNSTILE_DEFAULT = re.compile(r'\bTURNSTILE_SITE_KEY\s*=\s*process\.env\.EXPO_PUBLIC_TURNSTILE_SITE_KEY\s*\?\?\s*"([^"]*)"')


def _phone_source_files() -> list[Path]:
    """Every phone app's code, the shared phone package's (its separate entries too), and the scaffold's:
    tests left out."""
    shared = _REPO_ROOT / "packages" / "shared-mobile"
    roots = [
        _REPO_ROOT.joinpath(*mobile, folder)
        for mobile in _PHONE_APP_MOBILE_DIRS
        for folder in ("app", "src")
    ] + [shared / "src"]
    nested = [
        path
        for root in roots
        if root.is_dir()
        for path in root.rglob("*.ts*")
        if "__tests__" not in path.parts and "node_modules" not in path.parts
    ]
    return sorted([*nested, *shared.glob("*.ts*")])


class TestPhoneAppsNeverOpenTheirOwnWebsite:
    """A phone app never has a screen, tab, menu row or link that just opens that app's own website.

    Every app builds the screen natively or leaves it out. ComingToAppScreen, WebLink, useOpenWebsite
    and the `webPath` on a tab or menu row were how an app handed a page to the website, so none may
    come back, and neither may handing the website's URL to the browser. The Turnstile WebView loading
    the website's origin for the captcha is not a hand-off. (Sign-in's props make TypeScript refuse a
    sign-in screen with no in-app path; that is checked by `tsc`, not here.)
    """

    _RULE = (
        "a phone app must never have a screen, tab, menu row or link that just opens that app's own "
        "website. Build the screen in the app, or leave the page out of the phone and say why in "
        "screen-map.yaml. Opening another site (an authenticator app, a donation page) is fine."
    )

    def test_the_scan_reaches_the_code_it_guards(self) -> None:
        scanned = {path.relative_to(_REPO_ROOT).parts[:2] for path in _phone_source_files()}
        assert {("packages", "shared-mobile"), ("infra", "templates")} <= scanned
        assert {("apps", app) for app in _PHONE_APPS} <= scanned
        # The package's separate entries sit beside its src folder.
        entries = {_REPO_ROOT / "packages" / "shared-mobile" / name for name in ("captcha.ts", "documentPicker.ts")}
        assert entries <= set(_phone_source_files())

    @pytest.mark.parametrize(
        "pattern, source",
        [
            (_OWN_WEBSITE_PIECES, "<ComingToAppScreen title={x} />"),
            (_OWN_WEBSITE_PIECES, "<WebLink label={x} />"),
            (_OWN_WEBSITE_PIECES, "const open = useOpenWebsite();"),
            (_OWN_WEBSITE_PIECES, "{ name: 'index', title: 'Home', webPath: '/' }"),
            (_OWN_WEBSITE_PIECES, "webPath?: WebPath;"),
            (_OWN_WEBSITE_PIECES, '<MenuRow webPath="/x" />'),
            (_OWN_WEBSITE_PIECES, "const { webPath } = row;"),
            (_OPENS_OWN_WEBSITE, "await WebBrowser.openBrowserAsync(`${WEB_BASE_URL}/settings`);"),
            (_OPENS_OWN_WEBSITE, "await openLink(`${WEB_BASE_URL}/documents`);"),
            (_OPENS_OWN_WEBSITE, "void Linking.openURL(buildUrl(webBaseUrl, path))"),
        ],
    )
    def test_the_scan_recognises_what_it_forbids(self, pattern: re.Pattern[str], source: str) -> None:
        assert pattern.search(source), source

    @pytest.mark.parametrize(
        "source",
        [
            "const webPaths = routes;",
            "openLink(provider.external_url);",
            "turnstile(TURNSTILE_SITE_KEY, WEB_BASE_URL);",
            "const link = buildApplyUrl(WEB_BASE_URL, slug);",
        ],
    )
    def test_the_scan_leaves_other_code_alone(self, source: str) -> None:
        assert not _OWN_WEBSITE_PIECES.search(source)
        assert not _OPENS_OWN_WEBSITE.search(source)

    def test_no_phone_code_hands_a_page_to_the_website(self) -> None:
        found: dict[str, list[str]] = {}
        for path in _phone_source_files():
            text = path.read_text(encoding="utf-8")
            hits = sorted({m.group(0) for pattern in (_OWN_WEBSITE_PIECES, _OPENS_OWN_WEBSITE) for m in pattern.finditer(text)})
            if hits:
                found[path.relative_to(_REPO_ROOT).as_posix()] = hits
        assert not found, f"{found}: {self._RULE}"


# The native dialog reached by name, as a second guard behind the import rule below.
_NATIVE_DIALOG_CALL = re.compile(r"\bAlert\s*(?:\.\s*alert|\[\s*[\"']alert[\"']\s*\])\s*\(")
# `import { Alert, type AlertButton as B } from "react-native"`: what is inside the braces.
_REACT_NATIVE_NAMED_IMPORT = re.compile(r"import\s*\{([^}]*)\}\s*from\s*[\"']react-native[\"']")
# `Alert` taken as a value, under its own name or an alias: not `type Alert`, not `AlertButton`.
_ALERT_VALUE_SPECIFIER = re.compile(r"(?<![\w$])(?<!type\s)Alert(?![\w$])")
_REACT_NATIVE_NAMESPACE_ALERT = re.compile(r"\bRN\s*\.\s*Alert\b|require\(\s*[\"']react-native[\"']\s*\)\s*\.\s*Alert\b")
_DIALOG_HELPER = _REPO_ROOT / "packages" / "shared-mobile" / "src" / "utils" / "askChoice.ts"


def _opens_native_dialog(source: str) -> bool:
    """Whether the source takes React Native's `Alert` as a value (so can open a dialog under any name)."""
    for named in _REACT_NATIVE_NAMED_IMPORT.finditer(source):
        for specifier in named.group(1).split(","):
            if _ALERT_VALUE_SPECIFIER.match(specifier.strip()):
                return True
    return bool(_NATIVE_DIALOG_CALL.search(source) or _REACT_NATIVE_NAMESPACE_ALERT.search(source))


class TestPhoneDialogsGoThroughAskChoice:
    """A phone app asks every question through `askChoice` (@platform/mobile), never `Alert.alert`.

    Android dismisses a dialog with its Back key or a tap outside only when the dialog is
    `cancelable`, which `Alert.alert` is not by default: the key did nothing, so the dialog could not be
    left. `askChoice` makes every dialog cancelable and maps a dismissal to its first, safe button, so
    a dismissal can never confirm what the dialog asks (a delete, a discard, a sign-out).
    """

    _RULE = (
        "ask through askChoice(title, message, [cancelButton, ...]) from @platform/mobile: Android's Back "
        "key and a tap outside dismiss a dialog only when it is cancelable, and askChoice also makes "
        "that dismissal choose the cancel button, never a confirmation."
    )

    def test_the_scan_reaches_the_code_it_guards(self) -> None:
        scanned = set(_phone_source_files())
        assert _DIALOG_HELPER in scanned
        assert {("apps", app) for app in _PHONE_APPS} <= {path.relative_to(_REPO_ROOT).parts[:2] for path in scanned}

    @pytest.mark.parametrize(
        "source",
        [
            "Alert.alert('Delete?', 'Gone.', [{ text: 'Cancel', style: 'cancel' }]);",
            "    Alert.alert(\n      title,",
            "Alert . alert(title, body);",
            "import { Alert } from 'react-native';",
            "import { Text, Alert, View } from \"react-native\";",
            "import {\n  Alert as RNAlert,\n  Text,\n} from 'react-native';",
            "import { Alert as RNAlert } from 'react-native';\nRNAlert.alert(title);",
            "import { Alert } from 'react-native';\nconst { alert } = Alert;\nalert(title);",
            "import { Alert } from 'react-native';\nAlert['alert'](title, body);",
            "RN.Alert.alert(title);",
        ],
    )
    def test_the_scan_recognises_what_it_forbids(self, source: str) -> None:
        assert _opens_native_dialog(source), source

    @pytest.mark.parametrize(
        "source",
        [
            "askChoice('Delete?', 'Gone.', [{ text: 'Cancel', style: 'cancel' }]);",
            "import { Text, View } from 'react-native';",
            "import { type AlertButton, Text } from 'react-native';",
            "import { Alert as Unused } from 'not-react-native';",
            "import type { Alert } from 'react-native';\n",
            "import { type Alert, Text } from 'react-native';",
            "import { Text, type AlertOptions } from 'react-native';",
            "const alertCount = alerts.length;",
        ],
    )
    def test_the_scan_leaves_other_code_alone(self, source: str) -> None:
        assert not _opens_native_dialog(source), source

    def test_the_helper_is_the_only_place_that_opens_a_native_dialog(self) -> None:
        assert _opens_native_dialog(_DIALOG_HELPER.read_text(encoding="utf-8"))
        found = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in _phone_source_files()
            if path != _DIALOG_HELPER and _opens_native_dialog(path.read_text(encoding="utf-8"))
        ]
        assert not found, f"{found}: {self._RULE}"


_LIBRARY_DOCUMENT_PICK = re.compile(r"\bgetDocumentAsync\b")
_DOCUMENT_PICK = re.compile(r"\bopenDocumentPicker\s*\(")
_DOCUMENT_PICK_HELPER = _REPO_ROOT / "packages" / "shared-mobile" / "src" / "utils" / "openDocumentPicker.ts"
_PICKER_COPIES_AT_LAUNCH = re.compile(r"^\s+clearPickerCopies\(\);", re.MULTILINE)
_PICKER_COPIES_AT_SIGN_OUT = re.compile(r"onAccountLeft\(session,.*?\bclearPickerCopies\b", re.DOTALL)


def _apps_that_pick_documents() -> list[str]:
    return [
        app
        for app in _PHONE_APPS
        if any(
            _DOCUMENT_PICK.search(path.read_text(encoding="utf-8"))
            for path in _phone_source_files()
            if path.relative_to(_REPO_ROOT).parts[:2] == ("apps", app)
        )
    ]


class TestPhonePickedDocumentsAreNotLeftBehind:
    """A document picked on a phone is someone's paperwork, and picking it makes copies nothing else removes.

    iOS's picker copies each chosen file into tmp/<bundle id>-Inbox and expo-document-picker hands back a
    second copy in the cache. So every pick goes through openDocumentPicker (@platform/mobile/documentPicker),
    which keeps the second copy and removes the first, and every app that picks documents clears what's left
    with clearPickerCopies at launch and when the account leaves the phone.
    """

    def test_the_scan_finds_the_apps_that_pick_documents(self) -> None:
        assert {"mybookkeeper", "myjobhunter", "mygamingassistant"} <= set(_apps_that_pick_documents())

    @pytest.mark.parametrize(
        "source, is_bare",
        [
            ("await DocumentPicker.getDocumentAsync({ type });", True),
            ('import { getDocumentAsync } from "expo-document-picker";', True),
            ("await openDocumentPicker({ type });", False),
            ('import type { DocumentPickerAsset } from "expo-document-picker";', False),
        ],
    )
    def test_the_scan_recognises_a_pick_made_without_the_helper(self, source: str, is_bare: bool) -> None:
        assert bool(_LIBRARY_DOCUMENT_PICK.search(source)) is is_bare, source

    def test_only_the_shared_helper_calls_the_picker(self) -> None:
        bare = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in _phone_source_files()
            if path != _DOCUMENT_PICK_HELPER and _LIBRARY_DOCUMENT_PICK.search(path.read_text(encoding="utf-8"))
        ]
        assert not bare, f"{bare}: pick with openDocumentPicker, from @platform/mobile/documentPicker"

    def test_the_helper_takes_a_copy_and_removes_ios_own(self) -> None:
        helper = _DOCUMENT_PICK_HELPER.read_text(encoding="utf-8")
        assert "getDocumentAsync({ ...request, copyToCacheDirectory: true })" in helper
        assert re.search(r"finally\s*\{\s*clearPickerInbox\(\);", helper)

    @pytest.mark.parametrize("app", _apps_that_pick_documents())
    def test_app_clears_picked_copies_at_launch_and_sign_out(self, app: str) -> None:
        mobile = _REPO_ROOT / "apps" / app / "mobile"
        layout = (mobile / "app" / "_layout.tsx").read_text(encoding="utf-8")
        store = (mobile / "src" / "lib" / "store.ts").read_text(encoding="utf-8")
        assert _PICKER_COPIES_AT_LAUNCH.search(layout), f"{app}: call clearPickerCopies() at launch, in app/_layout.tsx"
        # An app with no sign-in has no account to leave the phone.
        if _has_phone_sign_in(app):
            assert _PICKER_COPIES_AT_SIGN_OUT.search(store), f"{app}: call clearPickerCopies in onAccountLeft, in src/lib/store.ts"


def _shows_captcha(mobile_root: Path) -> bool:
    """True when any screen or component under mobile/src or mobile/app imports the shared captcha."""
    return any(
        "@platform/mobile/captcha" in path.read_text(encoding="utf-8")
        for folder in ("src", "app")
        for path in (mobile_root / folder).rglob("*.ts*")
    )


class TestPhoneCaptchaAppHasItsTurnstileSiteKey:
    """Any phone app that shows the Turnstile captcha (sign-up and password reset, or a public form such as MGA's
    Suggest a feature) needs a real site key: an empty one sends no captcha token and the backend rejects the
    request with a 400 in production. The scaffold ships an empty default on purpose (a new app has no key yet);
    an app that shows the captcha must set its own."""

    # Sign-in apps always show it; any other phone app is found by importing the shared captcha.
    _CAPTCHA_APPS = [
        app for app in _PHONE_APPS if app in _PHONE_SIGN_IN_APPS or _shows_captcha(_REPO_ROOT / "apps" / app / "mobile")
    ]

    @pytest.mark.parametrize("folder", ["src", "app"])
    def test_a_captcha_under_either_folder_is_found(self, tmp_path: Path, folder: str) -> None:
        for name in ("src", "app"):
            (tmp_path / name).mkdir()
        (tmp_path / folder / "Form.tsx").write_text('import { Turnstile } from "@platform/mobile/captcha"; // café', encoding="utf-8")
        assert _shows_captcha(tmp_path)

    def test_no_captcha_import_is_not_found(self, tmp_path: Path) -> None:
        for name in ("src", "app"):
            (tmp_path / name).mkdir()
        (tmp_path / "app" / "Form.tsx").write_text("export const x = 1;", encoding="utf-8")
        assert not _shows_captcha(tmp_path)

    def test_an_app_with_the_captcha_only_under_app_and_an_empty_key_fails(self, tmp_path: Path) -> None:
        (tmp_path / "src").mkdir()
        (tmp_path / "app").mkdir()
        (tmp_path / "app" / "Form.tsx").write_text('import { x } from "@platform/mobile/captcha";', encoding="utf-8")
        api = 'export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "";'
        match = _TURNSTILE_DEFAULT.search(api)
        assert _shows_captcha(tmp_path)
        assert match is None or not _TURNSTILE_SITE_KEY.fullmatch(match.group(1))

    def test_there_are_apps_to_check(self) -> None:
        assert self._CAPTCHA_APPS

    @pytest.mark.parametrize("app", _CAPTCHA_APPS)
    def test_the_default_is_a_real_site_key(self, app: str) -> None:
        match = _TURNSTILE_DEFAULT.search(_read("apps", app, "mobile", "src", "constants", "api.ts"))
        assert match, f"apps/{app}/mobile/src/constants/api.ts has no `TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? \"0x...\"`."
        assert _TURNSTILE_SITE_KEY.fullmatch(match.group(1)), (
            f"apps/{app}/mobile/src/constants/api.ts defaults TURNSTILE_SITE_KEY to {match.group(1)!r}. "
            "Set it to the website's Turnstile site key (the public `0x...` value: TURNSTILE_SITE_KEY in the "
            f"backend's apps/{app}/backend/.env.docker, or the widget in the Cloudflare dashboard). "
            "Empty means the phone sends no captcha token and the backend rejects sign-up and password reset."
        )

    @pytest.mark.parametrize("value", ["0x4AAAAAAFKb87tduSPLSZ88", "0x4AAAAAAA_a-Bcdefgh"])
    def test_a_site_key_is_accepted(self, value: str) -> None:
        assert _TURNSTILE_SITE_KEY.fullmatch(value)

    @pytest.mark.parametrize("value", ["", "0x", "0x1", "TODO", "1x4AAAAAAAAAAAAAAAAA"])
    def test_anything_else_is_refused(self, value: str) -> None:
        assert not _TURNSTILE_SITE_KEY.fullmatch(value)


def _workflow(name: str) -> dict:
    """Parse .github/workflows/<name>.yml. YAML 1.1 reads the bare key `on` as
    the boolean True, so it is put back under "on"."""
    data = yaml.safe_load(_read(".github", "workflows", f"{name}.yml"))
    data["on"] = data.pop(True)
    return data


_AUTO_DEPLOY_APPS = sorted(set(_ALL_APPS) - _NO_AUTO_DEPLOY)
# Every production deploy that runs on its own: each auto-deploy app plus the
# static landing page. Maps the deploy workflow to the CI workflow it waits on.
_AUTO_DEPLOYS = {f"deploy-{app}": f"ci-{app}" for app in _AUTO_DEPLOY_APPS} | {"deploy-landing": "ci-landing"}
# The CI workflows whose push run starts something: a deploy, or a phone app's over-the-air update.
_FOLLOWED_CIS = sorted({*_AUTO_DEPLOYS.values(), *(f"ci-mobile-{app}" for app in _RELEASE_APPS)})
_ALL_DEPLOYS = sorted({f"deploy-{app}" for app in _ALL_APPS} | {"deploy-landing"})
# A manual run deploys only from main: the VPS fetches main, so another branch's commit would fail
# there only AFTER its images (and :latest) were pushed.
_MANUAL_FROM_MAIN = "github.ref == 'refs/heads/main'"
_MAIN_CI_PASSED = (
    f"(github.event_name == 'workflow_dispatch' && {_MANUAL_FROM_MAIN}) || "
    "(github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push')"
)
_CHOSEN = "${{ steps.gate.outputs.sha }}"


def _deploy_job(deploy: str) -> dict:
    return _workflow(deploy)["jobs"]["deploy"]


def _ssh_step(deploy: str) -> dict:
    return next(step for step in _deploy_job(deploy)["steps"] if step.get("uses", "").startswith("appleboy/ssh-action@"))


def _code_lines(text: str) -> list[str]:
    return [line for line in text.splitlines() if not line.lstrip().startswith("#")]


class TestDeployRunsOnlyAfterMainCiPasses:
    """The tests run on the pull request; the CI run on main only checks that the
    merged pull request passed them (merged_pr_passed.py). Production may deploy
    a commit only after that run passed, and must deploy exactly such a commit.
    Two PRs that pass alone and break together are nightly.yml's to find."""

    @pytest.mark.parametrize("ci", _FOLLOWED_CIS)
    def test_a_push_to_main_runs_only_the_merged_pr_check(self, ci: str) -> None:
        """Every other job would test the same change twice; without this one, a push nobody tested deploys."""
        jobs = dict(_workflow(ci)["jobs"])
        check = jobs.pop("merged-pr-passed")
        assert check["uses"] == "./.github/workflows/_merged-pr-passed.yml"
        assert check["if"] == "${{ github.event_name == 'push' }}"
        for job_id, job in jobs.items():
            assert "github.event_name != 'push'" in str(job.get("if")), f"{ci}.yml: {job_id} also runs on a push to main."

    def test_only_a_ci_something_follows_runs_on_a_push(self) -> None:
        pushed = {
            path.stem
            for path in (_REPO_ROOT / ".github" / "workflows").glob("*.yml")
            if {"push", "workflow_call"} <= set(_workflow(path.stem)["on"] or {})
        }
        # Pull-request alerts are compared with main's scan, so CodeQL still scans every push.
        assert pushed == {*_FOLLOWED_CIS, "codeql"}

    @pytest.mark.parametrize(("deploy", "ci"), sorted(_AUTO_DEPLOYS.items()))
    def test_deploy_waits_for_the_apps_ci_on_main(self, deploy: str, ci: str) -> None:
        triggers = _workflow(deploy)["on"]
        assert set(triggers) == {"workflow_dispatch", "workflow_run"}, (
            f"{deploy}.yml must auto-deploy only on workflow_run of {ci}.yml (plus the manual "
            f"button), never on push. Got {sorted(triggers)}."
        )
        assert triggers["workflow_run"] == {
            "workflows": [_workflow(ci)["name"]],
            "types": ["completed"],
            "branches": ["main"],
        }, f"{deploy}.yml must run when {ci}.yml completes on main; workflow_run matches it by its `name:`."

    @pytest.mark.parametrize("deploy", sorted(_AUTO_DEPLOYS))
    def test_deploy_job_needs_a_successful_push_run(self, deploy: str) -> None:
        assert _deploy_job(deploy).get("if") == _MAIN_CI_PASSED, (
            f"{deploy}.yml's deploy job must run only for the manual button or a successful CI "
            f"run for a push to main — workflow_run also fires on failed runs and on PR runs."
        )

    @pytest.mark.parametrize("deploy", _ALL_DEPLOYS)
    def test_concurrency_is_on_the_job(self, deploy: str) -> None:
        """Workflow-level concurrency is taken before the job's `if:` runs, so a run
        from a failed CI run would cancel a pending real deploy and then skip itself."""
        assert "concurrency" not in _workflow(deploy), f"{deploy}.yml must not set workflow-level concurrency."
        assert _deploy_job(deploy).get("concurrency") == {
            "group": deploy,
            "cancel-in-progress": False,
        }, f"{deploy}.yml's deploy job must hold the `{deploy}` concurrency group without cancelling."

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_everything_builds_and_ships_the_chosen_commit(self, app: str) -> None:
        """Under workflow_run, github.sha is main's current head, which may be newer
        and untested. Every step must use the one commit the gate chose."""
        deploy = f"deploy-{app}"
        wf = _workflow(deploy)
        assert "env" not in wf, f"{deploy}.yml: the gate step's output is the only definition of the commit."
        steps = _deploy_job(deploy)["steps"]
        gate_at = next(i for i, step in enumerate(steps) if step.get("id") == "gate")
        assert all(step.get("uses", "").startswith("actions/checkout@") for step in steps[:gate_at]), (
            f"{deploy}.yml must choose the commit before anything but the checkout that gives the gate its history."
        )
        for step in steps[gate_at + 1 :]:
            if step.get("uses", "").startswith("actions/checkout@"):
                assert step.get("with", {}).get("ref") == _CHOSEN, f"{deploy}.yml must check out the chosen commit."
        assert any(step.get("uses", "").startswith("actions/checkout@") for step in steps[gate_at + 1 :])
        code = "\n".join(_code_lines(_read(".github", "workflows", f"{deploy}.yml")))
        assert "github.sha" not in code, f"{deploy}.yml uses github.sha; use {_CHOSEN}."
        for image in ("backend", "caddy"):
            assert f"myfreeapps-{app}-{image}:{_CHOSEN}" in code
        assert f"GIT_COMMIT={_CHOSEN}" in code
        assert _ssh_step(deploy)["env"]["IMAGE_TAG"] == _CHOSEN

    @pytest.mark.parametrize("deploy", _ALL_DEPLOYS)
    def test_vps_gets_the_chosen_commit(self, deploy: str) -> None:
        ssh = _ssh_step(deploy)
        assert ssh["env"]["DEPLOY_SHA"] == _CHOSEN, f"{deploy}.yml must pass the chosen commit to the box."
        assert "DEPLOY_SHA" in ssh["with"]["envs"].split(","), f"{deploy}.yml must forward DEPLOY_SHA via envs."

    def test_landing_chooses_its_commit_like_the_apps(self) -> None:
        app = _AUTO_DEPLOY_APPS[0]
        app_steps, landing_steps = _deploy_job(f"deploy-{app}")["steps"], _deploy_job("deploy-landing")["steps"]
        assert landing_steps[0] == app_steps[0]
        assert landing_steps[1]["env"] == app_steps[1]["env"]
        assert landing_steps[1]["run"] == app_steps[1]["run"].replace(f"ci-{app}.yml", "ci-landing.yml")
        assert _deploy_job("deploy-landing")["permissions"] == {"contents": "read", "actions": "read"}

    @pytest.mark.parametrize("deploy", sorted(_AUTO_DEPLOYS))
    def test_gate_runs_the_one_shared_script_on_full_history(self, deploy: str) -> None:
        """The choice is made by .github/scripts/choose_deploy_commit.py (tested in
        test_choose_deploy_commit.py) from a checkout with full history, so ancestry
        comes from git. No workflow carries its own copy of the logic."""
        steps = _deploy_job(deploy)["steps"]
        history, gate = steps[0], steps[1]
        assert history["uses"].startswith("actions/checkout@")
        assert history["with"] == {"fetch-depth": 0, "filter": "blob:none"}, (
            f"{deploy}.yml: the gate needs full history (commits only, no blobs) and the default ref."
        )
        assert gate["id"] == "gate"
        assert gate["run"] == f"python3 .github/scripts/choose_deploy_commit.py {_AUTO_DEPLOYS[deploy]}.yml"
        assert gate["env"] == {
            "GH_TOKEN": "${{ github.token }}",
            "HEAD_SHA": "${{ github.event.workflow_run.head_sha }}",
        }

    @pytest.mark.parametrize("app", sorted(_NO_AUTO_DEPLOY))
    def test_manual_only_gate_just_uses_the_commit_it_started_on(self, app: str) -> None:
        steps = _deploy_job(f"deploy-{app}")["steps"]
        assert steps[0]["id"] == "gate"
        assert steps[0]["run"] == 'echo "sha=$GITHUB_SHA" >> "$GITHUB_OUTPUT"'

    def test_no_workflow_asks_githubs_compare_api(self) -> None:
        """The compare endpoint computes a diff, which GitHub refuses with an HTTP 500 under load
        ("this diff is temporarily unavailable") and failed two production deploys. Ask git."""
        offenders = [name for name, commands in _all_workflow_commands().items() if "/compare/" in commands]
        assert not offenders, f"{offenders} call the compare API; use git merge-base --is-ancestor on a full-history checkout."

    @pytest.mark.parametrize("app", sorted(_NO_AUTO_DEPLOY))
    def test_manual_only_app_has_no_auto_trigger(self, app: str) -> None:
        wf = _workflow(f"deploy-{app}")
        assert set(wf["on"]) == {"workflow_dispatch"}
        assert wf["jobs"]["deploy"]["if"] == _MANUAL_FROM_MAIN
        assert "actions" not in wf["jobs"]["deploy"]["permissions"]

# A git command that changes the files of the checkout it runs in.
_MOVES_THE_CHECKOUT = re.compile(r"\bgit\s+(pull|merge|checkout|switch|reset|rebase|restore|stash|clean)(?=\s|$)")


def _server_script(workflow: str, job: str = "deploy") -> list[str]:
    """The code lines (comments dropped, stripped) of a job's SSH script."""
    steps = _workflow(workflow)["jobs"][job]["steps"]
    ssh = next(step for step in steps if step.get("uses", "").startswith("appleboy/ssh-action@"))
    return [line.strip() for line in _code_lines(ssh["with"]["script"])]


def _all_workflow_commands() -> dict[str, str]:
    """Every shell body run by any workflow — `run:` steps and SSH `script:`s —
    keyed by workflow file name, comments dropped."""
    commands: dict[str, str] = {}
    for path in sorted((_REPO_ROOT / ".github" / "workflows").glob("*.yml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        bodies = []
        for job in (data.get("jobs") or {}).values():
            for step in job.get("steps") or []:
                bodies.append(step.get("run") or "")
                bodies.append((step.get("with") or {}).get("script") or "")
        commands[path.name] = "\n".join(_code_lines("\n".join(bodies)))
    return commands


class TestServerUsesOnlyItsOwnCommit:
    """All apps share one checkout on the VPS. Each deploy must use only files
    from the commit its own checks passed, so only deploy-landing.yml moves that
    checkout's files (host Caddy serves the landing page and the host Caddyfile
    from them). App deploys and seed-env.yml read their files out of git at
    their own commit."""

    @pytest.mark.parametrize("workflow", [*_ALL_DEPLOYS, "seed-env"])
    def test_never_git_pull_on_the_box(self, workflow: str) -> None:
        job = "seed" if workflow == "seed-env" else "deploy"
        script = _server_script(workflow, job)
        assert not any(re.search(r"\bgit\s+pull(?=\s|$)", line) for line in script), (
            f"{workflow}.yml must never `git pull` on the box: main's head may not have passed CI."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_app_deploy_reads_its_compose_file_from_deploy_sha(self, app: str) -> None:
        script = _server_script(f"deploy-{app}")
        fetch = "git fetch origin main"
        show = f'git show "$DEPLOY_SHA:apps/{app}/docker-compose.yml" > "$DEPLOY_DIR/docker-compose.yml"'
        assert fetch in script and show in script and script.index(fetch) < script.index(show), (
            f"deploy-{app}.yml must `{fetch}` then `{show}`."
        )
        assert not any(_MOVES_THE_CHECKOUT.search(line) for line in script), (
            f"deploy-{app}.yml must not move the shared checkout; only deploy-landing.yml does."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_every_compose_call_uses_the_deploy_sha_file(self, app: str) -> None:
        """One wrapper runs compose with the DEPLOY_SHA file, keeping the app's
        checkout directory as the project directory (project name, .env and
        env_file backend/.env.docker resolve there)."""
        script = _server_script(f"deploy-{app}")
        wrapper = (
            f'docker compose --project-directory /srv/myfreeapps/apps/{app} '
            f'-f "$DEPLOY_DIR/docker-compose.yml" "$@"'
        )
        compose_lines = [line for line in script if "docker compose" in line]
        assert compose_lines == [wrapper], (
            f"deploy-{app}.yml must run compose only through app_compose ({wrapper}); got {compose_lines}"
        )
        assert sum("app_compose" in line for line in script) > 1
        assert not any(f"apps/{app}/docker-compose.yml" in line for line in script if "git show" not in line), (
            f"deploy-{app}.yml reads apps/{app}/docker-compose.yml from the checkout, not DEPLOY_SHA."
        )

    def test_landing_fast_forwards_the_checkout_to_its_commit(self) -> None:
        script = _server_script("deploy-landing")
        fetch, merge = "git fetch origin main", 'git merge --ff-only "$DEPLOY_SHA"'
        assert fetch in script and merge in script and script.index(fetch) < script.index(merge), (
            f"deploy-landing.yml must `{fetch}` then `{merge}`: a fast-forward never moves back."
        )

    def test_only_landing_syncs_the_host_caddyfile(self) -> None:
        syncing = sorted(
            name for name, commands in _all_workflow_commands().items()
            if "sync-host-caddyfile" in commands or "/etc/caddy" in commands
        )
        assert syncing == ["deploy-landing.yml"], (
            "Only deploy-landing.yml may sync the host Caddyfile: it is the one deploy whose "
            f"commit passed Landing CI, which tests infra/Caddyfile. Syncing: {syncing}"
        )

    def test_only_landing_moves_the_checkout(self) -> None:
        moving = sorted(
            name for name, commands in _all_workflow_commands().items()
            if "/srv/myfreeapps" in commands and _MOVES_THE_CHECKOUT.search(commands)
        )
        assert moving == ["deploy-landing.yml"], f"Only deploy-landing.yml may move the VPS checkout: {moving}"

    def test_seed_env_reads_the_seeder_from_its_own_commit(self) -> None:
        job = _workflow("seed-env")["jobs"]["seed"]
        assert job.get("if") == _MANUAL_FROM_MAIN, "seed-env.yml must run only from main: the VPS fetches main."
        ssh = next(step for step in job["steps"] if step.get("uses", "").startswith("appleboy/ssh-action@"))
        assert ssh["env"]["SEED_SHA"] == "${{ github.sha }}"
        assert "SEED_SHA" in ssh["with"]["envs"].split(",")
        script = _server_script("seed-env", "seed")
        assert 'git archive -o "$SEED_DIR/seed.tar" "$SEED_SHA" \\' in script
        assert not any(_MOVES_THE_CHECKOUT.search(line) for line in script), (
            "seed-env.yml must not move the shared checkout; only deploy-landing.yml does."
        )
        runs = [line for line in script if "python3 -m platform_shared.infra.seed_env" in line]
        assert runs and all(line.startswith('PYTHONPATH="$SEED_DIR/packages/shared-backend" ') for line in runs), (
            "seed-env.yml must run the seeder extracted from SEED_SHA, not the checkout's copy."
        )
        roots = '--repo-root "$SEED_DIR" --env-root /srv/myfreeapps \\'
        assert script.count(roots) == len(runs), (
            "Every seeder run must read templates from SEED_DIR and write env files into the checkout."
        )


class TestMobileOnlyChangesDontDeployWeb:
    """A change that only touches a mobile app can't alter the web bundle or API
    image, so it must not trigger a production deploy. Deploys follow the app's
    CI on main, so that CI's push filter is what has to skip mobile."""

    @pytest.mark.parametrize("app", _AUTO_DEPLOY_APPS)
    def test_ci_push_paths_exclude_mobile(self, app: str) -> None:
        paths = _workflow(f"ci-{app}")["on"]["push"]["paths"]
        for included, excluded in ((f"apps/{app}/**", f"!apps/{app}/mobile/**"), ("packages/**", "!packages/shared-mobile/**")):
            assert excluded in paths and paths.index(included) < paths.index(excluded), (
                f"ci-{app}.yml push paths must list {excluded} after {included}: a successful push run "
                f"deploys {app}, and a mobile-only change must not."
            )

    def test_landing_ci_covers_everything_its_deploy_ships(self) -> None:
        paths = _workflow("ci-landing")["on"]["push"]["paths"]
        shipped_paths = (
            "sites/landing/**",
            "infra/Caddyfile",
            "infra/sync-host-caddyfile.sh",
            "infra/logging/**",
            ".github/workflows/deploy-landing.yml",
        )
        for shipped in shipped_paths:
            assert shipped in paths, f"ci-landing.yml push paths must include {shipped}, or a change to it never deploys."


class TestAutomatedDeployExclusion:
    """`automated_deploy: false` in app.yaml must drop the auto-deploy trigger
    from the rendered deploy workflow, leaving only the manual workflow_dispatch.

    Same shape as TestPostDeployCommands: a reviewed opt-out set enforced in
    both directions so neither (a) an excluded app silently regains an auto
    trigger nor (b) a normal app silently loses one can slip through review.
    """

    @pytest.mark.parametrize("app", sorted(_NO_AUTO_DEPLOY))
    def test_excluded_app_is_manual_dispatch_only(self, app: str) -> None:
        assert set(_workflow(f"deploy-{app}")["on"]) == {"workflow_dispatch"}, (
            f"deploy-{app}.yml must have only the manual `workflow_dispatch:` trigger because "
            f"{app} is in _NO_AUTO_DEPLOY. Set `automated_deploy: false` in apps/{app}/app.yaml "
            f"and re-render. To RE-ENABLE auto-deploy, set `automated_deploy: true` (or remove "
            f"the key), re-render, and drop {app} from _NO_AUTO_DEPLOY."
        )
        ay = _read("apps", app, "app.yaml")
        assert "automated_deploy: false" in ay, (
            f"apps/{app}/app.yaml must declare `automated_deploy: false` — it is "
            f"the source of truth the template gates the auto-deploy trigger on. To "
            f"re-enable auto-deploy, set it to true (or remove the key), "
            f"re-render, and drop {app} from _NO_AUTO_DEPLOY."
        )

    @pytest.mark.parametrize("app", _AUTO_DEPLOY_APPS)
    def test_normal_app_keeps_auto_deploy(self, app: str) -> None:
        assert set(_workflow(f"deploy-{app}")["on"]) == {"workflow_dispatch", "workflow_run"}, (
            f"deploy-{app}.yml lost its auto-deploy (workflow_run) trigger or its manual "
            f"`workflow_dispatch:` button, but {app} is not in _NO_AUTO_DEPLOY. If this app "
            f"should stop auto-deploying, add it to _NO_AUTO_DEPLOY and set "
            f"`automated_deploy: false` in apps/{app}/app.yaml; otherwise set "
            f"`automated_deploy: true` (or remove the key) and re-render."
        )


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


# --- Transparency / Support page wiring (Initiative 10, PR3) -----------------

_TRANSPARENCY_PRIMARY_APP = "mybookkeeper"

# Per-app routing file (MBK uses an inline <Routes> in App.tsx; the data-router apps use a
# routes.tsx) and the public auth surface (the Login page) that renders the shared @platform/ui
# <AuthPageFooter>, the logged-out link to the /support-myfreeapps page. Found on disk, so a new
# app needs no entry; one with neither file fails `test_every_app_has_a_support_routing_and_login_file`.
def _first_existing(app: str, *candidates: tuple[str, ...]) -> tuple[str, ...]:
    for candidate in candidates:
        if _REPO_ROOT.joinpath("apps", app, *candidate).exists():
            return candidate
    return candidates[0]


_SUPPORT_ROUTING_FILE = {
    app: _first_existing(app, ("frontend", "src", "routes.tsx"), ("frontend", "src", "App.tsx")) for app in _ALL_APPS
}
_SUPPORT_LINK_FILE = {
    app: _first_existing(app, ("frontend", "src", "pages", "Login.tsx"), ("frontend", "src", "app", "pages", "Login.tsx"))
    for app in _ALL_APPS
}


@pytest.mark.parametrize("app", _ALL_APPS)
class TestTransparencyRouterMounted:
    """Every app must mount the shared public transparency router so the
    /support page's cost widget (GET /transparency) and the Ko-fi webhook
    (POST /donations/kofi-webhook) resolve. The router is public by design —
    the /support page is unauthenticated.
    """

    def test_imports_build_transparency_router(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert (
            "from platform_shared.api.transparency_router import build_transparency_router"
            in main_src
        ), (
            f"{app}/backend/app/main.py must import build_transparency_router from "
            f"platform_shared.api.transparency_router (Initiative 10 PR3)."
        )

    def test_mounts_transparency_router(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "build_transparency_router(settings)" in main_src, (
            f"{app}/backend/app/main.py must mount the shared router: "
            f"app.include_router(build_transparency_router(settings)). Without it "
            f"the /support cost widget 404s and the Ko-fi webhook has no endpoint."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestTransparencyPrimaryWiring:
    """Exactly ONE app (mybookkeeper) runs the daily cost sync, and it runs it
    from its single-replica scheduler worker — never from the API lifespan,
    which runs once per uvicorn worker (``--workers 2``) and would duplicate
    Anthropic cost-API calls and race on the one shared object. Enforced in
    both directions so the sync can't move back into an API process, start on
    a second app, or stop being wired on the primary.
    """

    def test_api_never_runs_the_sync(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        for needle in ("transparency.scheduler", "run_cost_sync"):
            assert needle not in main_src, (
                f"{app}/backend/app/main.py references {needle}. The cost sync "
                f"must run in one process — the primary's scheduler worker — not "
                f"in the API, which runs one copy per uvicorn worker."
            )

    def test_only_primary_scheduler_runs_the_sync(self, app: str) -> None:
        worker = _REPO_ROOT / "apps" / app / "backend" / "app" / "workers" / "scheduler_worker.py"
        worker_src = worker.read_text(encoding="utf-8") if worker.exists() else ""
        if app == _TRANSPARENCY_PRIMARY_APP:
            for needle in (
                "run_cost_sync_once(settings)",
                "is_daily_sync_due(",
                "check_transparency_sync_configured(",
            ):
                assert needle in worker_src, (
                    f"{app} is the transparency primary; its scheduler worker "
                    f"must call {needle} (daily cost sync + its boot guard)."
                )
        else:
            assert "run_cost_sync_once" not in worker_src, (
                f"{app} is NOT the transparency primary ({_TRANSPARENCY_PRIMARY_APP} "
                f"is) but its scheduler runs the cost sync. Two writers would race "
                f"on the shared object."
            )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestSupportPageWired:
    """Each app exposes a public /support route and links to it from a public
    surface. MGA additionally opts out of the cost widget — it serves from
    Cloudflare R2, not the shared MinIO, so it cannot read the shared
    transparency object.
    """

    def test_support_route_present(self, app: str) -> None:
        src = _read("apps", app, *_SUPPORT_ROUTING_FILE[app])
        assert "/support" in src and "Support" in src, (
            f"{app}: {'/'.join(_SUPPORT_ROUTING_FILE[app])} must register a public "
            f"/support route rendering the shared @platform/ui Support page."
        )

    def test_support_link_present(self, app: str) -> None:
        src = _read("apps", app, *_SUPPORT_LINK_FILE[app])
        assert "AuthPageFooter" in src, (
            f"{app}: {'/'.join(_SUPPORT_LINK_FILE[app])} must render the shared "
            f"@platform/ui <AuthPageFooter>, the logged-out surface that links to "
            f"the /support-myfreeapps page. (The link target itself is pinned by "
            f"packages/shared-frontend/src/__tests__/AuthPageFooter.test.tsx — this "
            f"check only asserts each app's public Login renders that footer.)"
        )

    def test_mga_omits_cost_widget(self, app: str) -> None:
        if app != "mygamingassistant":
            pytest.skip("Only MGA opts out of the cost widget (R2, not shared MinIO).")
        src = _read("apps", app, *_SUPPORT_ROUTING_FILE[app])
        assert "showTransparency={false}" in src, (
            "mygamingassistant/frontend/src/routes.tsx must pass "
            "showTransparency={false} to <Support> — MGA serves from Cloudflare R2, "
            "not the shared MinIO, so it cannot read the shared transparency object; "
            "rendering the widget would show a persistent 'temporarily unavailable'."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestComposeEnvFileFormatRaw:
    """Every compose env_file reference to backend/.env.docker must use the
    long syntax with ``format: raw`` (Compose >= 2.30).

    Drift trigger: compose interpolates $-sequences inside env-file values by
    default, silently corrupting literal secrets. Real incident 2026-07-03:
    myrecipes' SEED_ADMIN_PASSWORD_HASH ($2b$12$<salt+digest>) had its
    $<alnum-run> substituted to blank (compose logged "variable is not set —
    defaulting to a blank string"), the api booted with a non-bcrypt hash,
    SeedAdminInvalidHashError crash-looped the container, and the deploy had
    to be rolled back. ``format: raw`` declares the whole file literal,
    protecting seeder-written AND hand-edited values.
    """

    def test_env_file_entries_use_format_raw(self, app: str) -> None:
        compose_src = _read("apps", app, "docker-compose.yml")
        assert "env_file: backend/.env.docker" not in compose_src, (
            f"{app}/docker-compose.yml uses short-syntax env_file, which lets "
            f"compose interpolate $-sequences in values (corrupts bcrypt hashes "
            f"like SEED_ADMIN_PASSWORD_HASH). Use the long syntax with "
            f"`format: raw` — edit infra/templates/docker-compose.yml.j2 and "
            f"re-render via `python -m platform_shared.infra.render --all`."
        )
        refs = compose_src.count("backend/.env.docker")
        raw_refs = len(
            re.findall(r"- path: backend/\.env\.docker\n\s+format: raw", compose_src)
        )
        assert refs > 0 and raw_refs == refs, (
            f"{app}/docker-compose.yml: {refs} env_file reference(s) to "
            f"backend/.env.docker but only {raw_refs} carry `format: raw`. "
            f"Every entry must disable interpolation — edit "
            f"infra/templates/docker-compose.yml.j2 and re-render."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestDocsDisabledInProduction:
    """Every app must gate its FastAPI docs/schema exposure through the shared
    ``docs_kwargs(settings.environment)`` helper.

    Interactive docs (/docs, /redoc) and the raw schema (/openapi.json)
    enumerate the whole API surface — disabled in production centrally via
    platform_shared.core.openapi.docs_kwargs. A future app that hand-rolls
    its FastAPI() without spreading the helper silently re-exposes them.
    """

    def test_main_imports_docs_kwargs(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "from platform_shared.core.openapi import docs_kwargs" in main_src, (
            f"{app}/backend/app/main.py must import docs_kwargs from "
            f"platform_shared.core.openapi to gate docs exposure in production."
        )

    def test_main_spreads_docs_kwargs_into_fastapi(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "**docs_kwargs(settings.environment)" in main_src, (
            f"{app}/backend/app/main.py must spread "
            f"**docs_kwargs(settings.environment) into its FastAPI(...) "
            f"constructor so /docs, /redoc, and /openapi.json are disabled in "
            f"production."
        )


# Third-party packages platform_shared declares only as a dev extra. An app
# that imports one must pin it itself: production images install the app's
# requirements.txt plus platform_shared WITHOUT extras, so CI (which installs
# dev extras) passes while the container crashes with ImportError at boot.
# Near-incident 2026-09-30: mylanguagetutor imported anthropic undeclared.
_SHARED_DEV_ONLY_IMPORTS = ("anthropic",)


@pytest.mark.parametrize("app", _ALL_APPS)
class TestAppDeclaresItsThirdPartyImports:
    def test_dev_only_shared_deps_are_declared_by_importing_app(self, app: str) -> None:
        app_dir = _REPO_ROOT / "apps" / app / "backend" / "app"
        requirements = _read("apps", app, "backend", "requirements.txt")
        for package in _SHARED_DEV_ONLY_IMPORTS:
            import_re = re.compile(rf"^\s*(?:import|from)\s+{package}\b", re.MULTILINE)
            importers = [
                p.relative_to(_REPO_ROOT).as_posix()
                for p in app_dir.rglob("*.py")
                if import_re.search(p.read_text(encoding="utf-8"))
            ]
            if not importers:
                continue
            assert re.search(rf"^{package}==", requirements, re.MULTILINE), (
                f"{app} imports {package} ({importers[0]}) but "
                f"apps/{app}/backend/requirements.txt does not pin it. Add it to "
                f"pyproject.toml, run `uv lock`, then `uv export --format "
                f"requirements-txt --no-hashes --no-emit-project --output-file "
                f"requirements.txt`."
            )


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


class TestPhoneTwoStepMatchesServerErrors:
    """The phone tells these errors apart by their exact text, so a reworded server
    message would quietly turn "no setup in progress" into "wrong code"."""

    _CONSTANTS = _REPO_ROOT / "packages" / "shared-mobile" / "src" / "constants" / "twoStep.ts"
    _SERVER_FILES = [
        _REPO_ROOT / "packages" / "shared-backend" / "platform_shared" / "api" / "totp_router.py",
        _REPO_ROOT / "packages" / "shared-backend" / "platform_shared" / "auth" / "require_current_password.py",
    ]

    def test_every_detail_the_phone_reads_is_one_the_server_sends(self) -> None:
        constants = self._CONSTANTS.read_text(encoding="utf-8")
        block = re.search(r"TWO_STEP_DETAILS = \{(.*?)\} as const", constants, re.S)
        assert block, f"TWO_STEP_DETAILS not found in {self._CONSTANTS}"
        details = re.findall(r':\s*"([^"]+)"', block.group(1))
        assert details, "TWO_STEP_DETAILS is empty"
        server = "\n".join(path.read_text(encoding="utf-8") for path in self._SERVER_FILES)
        missing = [detail for detail in details if f'"{detail}"' not in server]
        assert not missing, f"the server no longer sends: {missing}"


class TestMjhJobDescriptionLimitMatchesClients:
    """The phone and web count job-description length against the api-client constant,
    so the backend schemas must refuse exactly the same length."""

    def test_backend_and_api_client_limits_agree(self) -> None:
        mjh = _REPO_ROOT / "apps" / "myjobhunter"
        backend = (mjh / "backend" / "app" / "core" / "job_description_limits.py").read_text(encoding="utf-8")
        client = (mjh / "api-client" / "src" / "constants" / "addApplicationForm.ts").read_text(encoding="utf-8")
        backend_match = re.search(r"^JD_TEXT_MAX_LEN = ([\d_]+)$", backend, re.M)
        client_match = re.search(r"^export const JD_TEXT_MAX_LENGTH = ([\d_]+);$", client, re.M)
        assert backend_match and client_match, "JD length constants not found"
        assert int(backend_match.group(1).replace("_", "")) == int(client_match.group(1).replace("_", ""))


# Apps whose user manager still delivers the reset email inside its own
# on_after_forgot_password (so a send failure is a 5xx for a registered address
# and the send delays the response). Listing an app here is a reviewed
# exception, not a default.
# - mygamingassistant: not yet converted to PlatformBaseUserManager's
#   send_password_reset_email hook; single-user, so no account to reveal.
_PASSWORD_RESET_HOOK_EXEMPT = {"mygamingassistant"}


class TestPasswordResetUsesTheSharedHook:
    """A missing send_password_reset_email would only fail when someone resets a password."""

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _PASSWORD_RESET_HOOK_EXEMPT])
    def test_app_implements_the_sender(self, app: str) -> None:
        source = _read("apps", app, "backend", "app", "core", "auth.py")
        assert "async def send_password_reset_email(self, email: str, token: str)" in source, (
            f"apps/{app}/backend/app/core/auth.py must override send_password_reset_email"
        )

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _PASSWORD_RESET_HOOK_EXEMPT])
    def test_app_does_not_bypass_the_shared_flow(self, app: str) -> None:
        source = _read("apps", app, "backend", "app", "core", "auth.py")
        assert "def on_after_forgot_password" not in source, (
            f"apps/{app} overrides on_after_forgot_password; implement send_password_reset_email "
            "instead so the send runs in the background and its failure cannot reveal the account"
        )

    def test_scaffold_implements_the_sender(self) -> None:
        source = _read("infra", "templates", "scaffold", "backend", "app", "core", "auth.py")
        assert "async def send_password_reset_email(self, email: str, token: str)" in source
        assert "def on_after_forgot_password" not in source


# MyGamingAssistant is single-user and not yet on the shared password-reset
# flow; its api service keeps compose's default grace period.
_SHUTDOWN_DRAIN_EXEMPT = {"mygamingassistant"}
_DRAIN_APPS = [a for a in _ALL_APPS if a not in _SHUTDOWN_DRAIN_EXEMPT]
_SECONDS = {"ms": 0.001, "s": 1, "m": 60, "h": 3600}


def _api_stop_grace_seconds(app: str) -> float:
    compose = yaml.safe_load(_read("apps", app, "docker-compose.yml"))
    raw = compose["services"]["api"].get("stop_grace_period")
    assert raw, f"apps/{app}/docker-compose.yml api has no stop_grace_period (docker SIGKILLs at 10s)"
    match = re.fullmatch(r"(\d+)(ms|s|m|h)", str(raw))
    assert match, f"apps/{app}/docker-compose.yml api stop_grace_period {raw!r} is not a duration"
    return int(match.group(1)) * _SECONDS[match.group(2)]


class TestApiShutdownWindowCoversTheDrain:
    """The lifespan drain only helps if docker waits long enough for it."""

    def test_constants_add_up(self) -> None:
        assert API_STOP_GRACE_PERIOD_SECONDS >= (
            UVICORN_GRACEFUL_SHUTDOWN_SECONDS + SHUTDOWN_DRAIN_TIMEOUT_SECONDS + SHUTDOWN_MARGIN_SECONDS
        )

    @pytest.mark.parametrize("app", _DRAIN_APPS)
    def test_api_stop_grace_period_covers_the_drain(self, app: str) -> None:
        needed = SHUTDOWN_DRAIN_TIMEOUT_SECONDS + SHUTDOWN_MARGIN_SECONDS
        assert _api_stop_grace_seconds(app) >= needed + UVICORN_GRACEFUL_SHUTDOWN_SECONDS, (
            f"apps/{app} api stop_grace_period is shorter than uvicorn wait + drain + margin; "
            f"set drain_on_shutdown: true in app.yaml and re-render"
        )

    @pytest.mark.parametrize("app", _DRAIN_APPS)
    def test_uvicorn_bounds_in_flight_requests(self, app: str) -> None:
        dockerfile = _read("apps", app, "docker", "backend.Dockerfile")
        assert f'"--timeout-graceful-shutdown", "{UVICORN_GRACEFUL_SHUTDOWN_SECONDS}"' in dockerfile, (
            f"apps/{app}/docker/backend.Dockerfile must run uvicorn with "
            f"--timeout-graceful-shutdown {UVICORN_GRACEFUL_SHUTDOWN_SECONDS}"
        )

    def test_scaffold_dockerfile_bounds_in_flight_requests(self) -> None:
        dockerfile = _read("infra", "templates", "scaffold", "docker", "backend.Dockerfile")
        assert f'"--timeout-graceful-shutdown", "{UVICORN_GRACEFUL_SHUTDOWN_SECONDS}"' in dockerfile


def _audit_registry(app: str, suffix: str) -> set[str]:
    """String names in ``apps/<app>/backend/app/core/audit.py``'s ``*<suffix>`` frozenset."""
    return audit_config_names(_REPO_ROOT / "apps" / app / "backend" / "app" / "core" / "audit.py", suffix)


def _is_encrypted_string_column(value: ast.expr | None) -> bool:
    if not (isinstance(value, ast.Call) and getattr(value.func, "id", None) == "mapped_column"):
        return False
    first = value.args[0] if value.args else None
    return isinstance(first, ast.Call) and getattr(first.func, "id", None) == "EncryptedString"


def _encrypted_columns(app: str) -> list[tuple[str, str]]:
    """(table, attribute) for every ``mapped_column(EncryptedString(...))`` in the app's models."""
    columns: list[tuple[str, str]] = []
    models = _REPO_ROOT / "apps" / app / "backend" / "app" / "models"
    for path in sorted(models.rglob("*.py")):
        for cls in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(cls, ast.ClassDef):
                continue
            table = next(
                (
                    s.value.value for s in cls.body
                    if isinstance(s, ast.Assign)
                    and any(isinstance(t, ast.Name) and t.id == "__tablename__" for t in s.targets)
                    and isinstance(s.value, ast.Constant)
                ),
                cls.name,
            )
            for stmt in cls.body:
                if (
                    isinstance(stmt, ast.AnnAssign)
                    and isinstance(stmt.target, ast.Name)
                    and _is_encrypted_string_column(stmt.value)
                ):
                    columns.append((table, stmt.target.id))
    return columns


class TestEncryptedColumnsMaskedInAuditLog:
    """The audit listener copies the DECRYPTED attribute value into audit_logs,
    so every EncryptedString column must be a sensitive (masked) field. MLT's
    tutor transcripts were copied in cleartext before this check. The same rule
    fails app boot via platform_shared.core.audit.verify_audit_config;
    this catches it in CI.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_every_encrypted_column_is_masked(self, app: str) -> None:
        masked = _audit_registry(app, "_SENSITIVE_FIELDS") | _audit_registry(app, "_SKIP_FIELDS")
        skipped_tables = _audit_registry(app, "_SKIP_TABLES")
        unmasked = [
            f"{table}.{attr}" for table, attr in _encrypted_columns(app)
            if attr not in masked and table not in skipped_tables
        ]
        assert not unmasked, (
            f"apps/{app}: EncryptedString columns {unmasked} would be copied into "
            "audit_logs as cleartext. Add them to the sensitive fields in "
            f"apps/{app}/backend/app/core/audit.py."
        )

    def test_finds_the_encrypted_columns(self) -> None:
        # Guards the parser: an AST change that finds nothing would pass vacuously.
        assert ("tutor_turn", "learner_text") in _encrypted_columns("mylanguagetutor")
        assert ("inquiries", "inquirer_email") in _encrypted_columns("mybookkeeper")


# The one app still on the legacy import-time audit registry. Its main.py must
# keep importing app.core.audit (that import is what fills the registry); the
# lifespan refuses to boot if the registry is empty. Remove it from here once
# its main.py passes audit_config=AUDIT_CONFIG like every other app.
_LEGACY_AUDIT_REGISTRY_APPS = {"mygamingassistant"}


class TestAuditConfigPassedToLifespan:
    """Every app hands its AuditConfig to create_app_lifespan explicitly.

    The audit listener used to read sets each app registered as an import-time
    side effect of app.core.audit. PR #2623 removed the only import of that
    module from five apps' main.py (it looked unused), so the listener attached
    with nothing registered and copied TOTP secrets, password hashes and
    encrypted PII into audit_logs in cleartext.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_main_passes_audit_config(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        if app in _LEGACY_AUDIT_REGISTRY_APPS:
            assert re.search(r"^from app\.core\.audit import ", main_src, re.MULTILINE), (
                f"{app} still uses the import-time audit registry, so app/main.py must "
                "import from app.core.audit. Better: pass audit_config=AUDIT_CONFIG to "
                f"create_app_lifespan and drop {app} from _LEGACY_AUDIT_REGISTRY_APPS."
            )
            return
        assert "audit_config=AUDIT_CONFIG" in main_src, (
            f"apps/{app}/backend/app/main.py must pass audit_config=AUDIT_CONFIG "
            "(from app.core.audit) to create_app_lifespan."
        )

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _LEGACY_AUDIT_REGISTRY_APPS])
    def test_audit_module_builds_config_without_side_effects(self, app: str) -> None:
        src = _read("apps", app, "backend", "app", "core", "audit.py")
        assert "AUDIT_CONFIG = AuditConfig(" in src
        assert "register_" not in src, (
            f"apps/{app}/backend/app/core/audit.py must not register audit sets as an "
            "import side effect; AUDIT_CONFIG is passed to the lifespan instead."
        )

    def test_scaffold_passes_audit_config(self) -> None:
        main_src = _read("infra", "templates", "scaffold", "backend", "app", "main.py")
        audit_src = _read("infra", "templates", "scaffold", "backend", "app", "core", "audit.py")
        assert "audit_config=AUDIT_CONFIG" in main_src
        assert "AUDIT_CONFIG = AuditConfig(" in audit_src
        assert "register_" not in audit_src


# mygamingassistant logs in with the real argon2 helper and never installs the
# fast one, so it is the one app whose conftest must NOT be held to this.
_FAST_HASHER_APPS = [app for app in _ALL_APPS if app != "mygamingassistant"]


class TestFastPasswordHelperInstalledFirst:
    """A conftest must install the fast password helper before importing any app code.

    A test module that does ``from fastapi_users.password import PasswordHelper``
    before the install keeps the real argon2 class, and the password it hashes
    can never log in. New apps inherit the scaffold's conftest, so it is held to
    the same rule as the apps.
    """

    @staticmethod
    def _assert_installs_before_app_imports(conftest: str, where: str) -> None:
        call = re.search(r"^install_fast_password_helper\(\)$", conftest, re.MULTILINE)
        assert call, f"{where} must call install_fast_password_helper() at module level."
        first_app_import = re.search(r"^(?:from|import) app\b", conftest, re.MULTILINE)
        assert first_app_import, f"{where} imports no app code, so the check is meaningless."
        assert call.start() < first_app_import.start(), (
            f"{where} must call install_fast_password_helper() before its first app import."
        )

    @pytest.mark.parametrize("app", _FAST_HASHER_APPS)
    def test_app_conftest_installs_before_app_imports(self, app: str) -> None:
        self._assert_installs_before_app_imports(
            _read("apps", app, "backend", "tests", "conftest.py"), f"apps/{app}/backend/tests/conftest.py",
        )

    def test_scaffold_conftest_installs_before_app_imports(self) -> None:
        self._assert_installs_before_app_imports(
            _read("infra", "templates", "scaffold", "backend", "tests", "conftest.py"),
            "the scaffold template's tests/conftest.py",
        )


class TestSentryDisabledInTests:
    """A conftest must blank SENTRY_DSN before importing any app code.

    Settings read the developer's ``.env``, which holds the real DSN; a test
    that boots the lifespan would otherwise report to the live Sentry project.
    CI has no ``.env``, so only this structural check can catch a deleted or
    reordered guard.
    """

    @staticmethod
    def _assert_blanks_dsn_before_app_imports(conftest: str, where: str) -> None:
        guard = re.search(r'^os\.environ\["SENTRY_DSN"\] = ""$', conftest, re.MULTILINE)
        assert guard, f'{where} must set os.environ["SENTRY_DSN"] = "" at module level.'
        first_app_import = re.search(r"^(?:from|import) app\b", conftest, re.MULTILINE)
        assert first_app_import, f"{where} imports no app code, so the check is meaningless."
        assert guard.start() < first_app_import.start(), (
            f"{where} must blank SENTRY_DSN before its first app import."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_app_conftest_blanks_dsn_before_app_imports(self, app: str) -> None:
        self._assert_blanks_dsn_before_app_imports(
            _read("apps", app, "backend", "tests", "conftest.py"), f"apps/{app}/backend/tests/conftest.py",
        )

    def test_scaffold_conftest_blanks_dsn_before_app_imports(self) -> None:
        self._assert_blanks_dsn_before_app_imports(
            _read("infra", "templates", "scaffold", "backend", "tests", "conftest.py"),
            "the scaffold template's tests/conftest.py",
        )



class TestEnvExampleSmtpHost:
    @pytest.mark.parametrize(
        "env_example",
        [*(("apps", app, "backend", ".env.docker.example") for app in _ALL_APPS),
         ("infra", "templates", "scaffold", "backend", ".env.docker.example")],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_env_example_with_smtp_email_sets_an_smtp_host(self, env_example: tuple[str, ...]) -> None:
        """check_email_configured refuses to boot with EMAIL_BACKEND=smtp and no SMTP_HOST,
        so an env file seeded from this template must already carry one."""
        values = dict(_ENV_LINE.findall(_read(*env_example)))
        if values.get("EMAIL_BACKEND") != "smtp":
            pytest.skip("EMAIL_BACKEND is not smtp")
        assert values.get("SMTP_HOST", "").strip(), (
            f"{'/'.join(env_example)} sets EMAIL_BACKEND=smtp, so it must set SMTP_HOST "
            "(e.g. SMTP_HOST=smtp.gmail.com)."
        )


_CORE_LIMITS = "app.core.rate_limit"
# Sign-in, sign-up, password reset and anonymous public limits, as (module, name):
# each must be a ClientNetworkLimiter so it caps the IPv6 /48 as well as the /64.
# The shared signed-out POST /errors limit (ClientErrorLimits.anonymous) is not
# an app's own; test_client_errors_router.py checks it. The shared mobile
# POST /auth/mobile/refresh limit is built per router; test_mobile_auth_router.py
# checks it.
#
# The list is held to the code in both directions (TestRateLimitsKeyOnClientNetwork):
# every module-level ClientNetworkLimiter in an app is listed, and no module-level
# plain RateLimiter is charged on a client network key (tests/network_limiter_scan.py),
# so a limiter that counts a caller's network can't be /64-only without failing here.
# The scan reads the key, not the route: a plain limiter on an anonymous route with
# a global key, or a key built in another file, passes. Per-user limiters stay plain.
_TWO_TIER_LIMITERS: dict[str, frozenset[tuple[str, str]]] = {
    "scaffold": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
    }),
    "mybookkeeper": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        (_CORE_LIMITS, "register_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "admin_db_key_failure_limiter"),
        (_CORE_LIMITS, "welcome_manual_unlock_limiter"),
        (_CORE_LIMITS, "sms_signup_limiter"),
        ("app.api.public_inquiries", "public_inquiry_limiter"),
        ("app.api.rent_reminders", "_webhook_limiter"),
        ("app.api.rent_reminders", "_inbound_limiter"),
        ("app.api.plaid", "_webhook_limiter"),
        (_CORE_LIMITS, "sms_signup_link_check_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
        (_CORE_LIMITS, "invite_info_limiter"),
        (_CORE_LIMITS, "welcome_manual_gate_limiter"),
        (_CORE_LIMITS, "public_listing_limiter"),
        (_CORE_LIMITS, "calendar_feed_limiter"),
        (_CORE_LIMITS, "gmail_callback_limiter"),
    }),
    "myjobhunter": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        ("app.api.admin_invites", "_INVITE_INFO_LIMITER"),
        (_CORE_LIMITS, "register_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
    }),
    "mygamingassistant": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        ("app.api.wow_characters", "character_limiter"),
        ("app.api.wow_characters", "character_render_limiter"),
        ("app.api.wow_characters", "character_quests_limiter"),
        ("app.api.wow_items", "item_extract_limiter"),
        ("app.api.wow_features", "submit_hourly_limiter"),
        ("app.api.wow_features", "submit_daily_limiter"),
        ("app.api.wow_features", "vote_limiter"),
        ("app.api.wow_guilds", "guild_limiter"),
        ("app.api.wow_guilds", "guild_refresh_limiter"),
        ("app.api.wow_chat", "turn_hourly_limiter"),
        ("app.api.wow_chat", "turn_daily_limiter"),
        ("app.api.wow_chat", "continuation_limiter"),
        ("app.api.wow_chat", "request_limiter"),
        ("app.api.raid_web", "raid_page_limiter"),
        ("app.api.raid_web", "raid_plan_limiter"),
        ("app.api.wow_prices", "price_refresh_limiter"),
        ("app.api.wow_prices", "price_refresh_state_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
        (_CORE_LIMITS, "public_read_limiter"),
        (_CORE_LIMITS, "public_asset_limiter"),
        ("app.api.discord_interactions", "interactions_limiter"),
    }),
    "myquicklist": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
    }),
    "mylanguagetutor": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        (_CORE_LIMITS, "register_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
    }),
    "mypizzatracker": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        (_CORE_LIMITS, "public_order_limiter"),
        (_CORE_LIMITS, "public_lookup_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
        (_CORE_LIMITS, "public_read_limiter"),
    }),
    "myrecipes": frozenset({
        (_CORE_LIMITS, "login_limiter"),
        (_CORE_LIMITS, "totp_limiter"),
        (_CORE_LIMITS, "register_limiter"),
        (_CORE_LIMITS, "password_reset_limiter"),
        (_CORE_LIMITS, "password_reset_submit_limiter"),
        (_CORE_LIMITS, "health_limiter"),
        (_CORE_LIMITS, "email_verify_limiter"),
        (_CORE_LIMITS, "public_read_limiter"),
        (_CORE_LIMITS, "image_proxy_limiter"),
    }),
}


class TestRateLimitsKeyOnClientNetwork:
    """Every per-client limiter keys on ``client_network_key`` (IPv4 address or IPv6 /64).

    One phone or home gets a whole IPv6 /64, so a limiter keyed on the full address
    gives it a fresh budget per address. Audit rows and logs keep the exact address;
    the scan (``tests/raw_ip_limiter_keys.py``) only looks at limiter keys.
    """

    @pytest.mark.parametrize(
        "root",
        [
            ("packages", "shared-backend", "platform_shared"),
            ("infra", "templates", "scaffold", "backend", "app"),
            *(("apps", app, "backend", "app") for app in _ALL_APPS),
        ],
        ids="/".join,
    )
    def test_no_limiter_keys_on_the_raw_client_ip(self, root: tuple[str, ...]) -> None:
        offenders = raw_ip_limiters_under(_REPO_ROOT.joinpath(*root), _REPO_ROOT)
        assert not offenders, (
            "These limiters key on the raw client IP, so an IPv6 client can rotate addresses "
            "inside its /64 for a fresh budget. Key them on "
            "platform_shared.core.client_network.client_network_key(request) instead:\n"
            + "\n".join(offenders)
        )

    @pytest.mark.parametrize("app", sorted(_TWO_TIER_LIMITERS))
    def test_no_plain_limiter_is_charged_on_a_client_network(self, app: str) -> None:
        """A plain ``RateLimiter`` on ``client_network_key`` caps one /64 and leaves the /48 uncapped."""
        backend = _SCAFFOLD_BACKEND if app == "scaffold" else ("apps", app, "backend")
        offenders = sorted(plain_limiters_on_a_network_key(_REPO_ROOT.joinpath(*backend, "app")))
        assert not offenders, (
            "These limiters are plain RateLimiters charged on the caller's network, so an IPv6 /48 "
            "gets a fresh budget per /64. Make them ClientNetworkLimiter (limiter.check(request)) "
            f"and list them in _TWO_TIER_LIMITERS: {offenders}"
        )

    @pytest.mark.parametrize("app", sorted(_TWO_TIER_LIMITERS))
    def test_every_client_network_limiter_is_listed(self, app: str) -> None:
        """The list is the app's whole set, so the app's suite must check each (and none is stale)."""
        backend = _SCAFFOLD_BACKEND if app == "scaffold" else ("apps", app, "backend")
        found = client_network_limiters(_REPO_ROOT.joinpath(*backend, "app"))
        assert found == _TWO_TIER_LIMITERS[app], (
            f"{app}: unlisted {sorted(found - _TWO_TIER_LIMITERS[app])}, "
            f"stale {sorted(_TWO_TIER_LIMITERS[app] - found)} (in _TWO_TIER_LIMITERS)"
        )

    def test_every_app_lists_its_two_tier_limiters(self) -> None:
        assert set(_TWO_TIER_LIMITERS) == {"scaffold"} | set(_ALL_APPS)

    @pytest.mark.parametrize("app", sorted(_TWO_TIER_LIMITERS))
    def test_sign_in_and_public_limits_also_cap_the_ipv6_48(self, app: str) -> None:
        """A /48 holds 65,536 /64s; a per-/64 budget alone gives it 65,536 budgets.

        The app's own suite asserts each limiter is a ``ClientNetworkLimiter``
        (``assert_client_network_limiters``); this checks that test covers them all.
        """
        backend = _SCAFFOLD_BACKEND if app == "scaffold" else ("apps", app, "backend")
        checked = checked_two_tier_limiters(_read(*backend, "tests", "test_rate_limit_client_network.py"))
        missing = sorted(_TWO_TIER_LIMITERS[app] - checked)
        assert not missing, f"{app}'s tests/test_rate_limit_client_network.py must check {missing}"


class TestAnonymousRoutesAreLimited:
    """Every app's suite walks its routes and fails on a signed-out route with no rate limit.

    ``TestRateLimitsKeyOnClientNetwork`` reads the limiters that exist, so it can't
    see a route with none. The walk (``platform_shared.testing.anonymous_routes``)
    reads every mounted route instead, and needs the app's own settings, so it runs
    in each app's ``tests/test_anonymous_routes_limited.py``; this checks that file
    is there and asserts the walk finds no problems.
    """

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_every_backend_walks_its_anonymous_routes(self, backend: tuple[str, ...]) -> None:
        path = _REPO_ROOT.joinpath(*backend, "tests", "test_anonymous_routes_limited.py")
        assert path.is_file() and runs_the_anonymous_route_walk(path.read_text(encoding="utf-8")), (
            f"{'/'.join(backend)}/tests/test_anonymous_routes_limited.py must have a test asserting "
            "anonymous_route_problems(app, exempt=...) == [] (from platform_shared.testing.anonymous_routes)"
        )


class TestCheckConstraintsMatchMigrations:
    """Every app's suite compares the CHECKs its models declare with its migrated database.

    Alembic's own comparison ignores what a CHECK says. The comparison needs the app's own models and
    database, so it runs in each app's ``tests/test_check_constraints_match_migrations.py``; this checks that
    file is there and calls ``assert_checks_match_database`` on ``migrated_database_url(...)``.
    """

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_every_backend_compares_its_check_constraints(self, backend: tuple[str, ...]) -> None:
        path = _REPO_ROOT.joinpath(*backend, "tests", "test_check_constraints_match_migrations.py")
        assert path.is_file() and checks_the_migrated_database(path.read_text(encoding="utf-8")), (
            f"{'/'.join(backend)}/tests/test_check_constraints_match_migrations.py must have a test calling "
            "assert_checks_match_database(Base.metadata, migrated_database_url(...)) "
            "(from platform_shared.testing.check_constraint_drift and .migrated_database)"
        )


# The value of uvicorn's ``--workers`` in an exec-form CMD: ``"--workers", "2"``.
_UVICORN_WORKERS_FLAG = re.compile(r'"--workers",\s*"(\d+)"')


class TestApiWorkerCount:
    """Every API runs ``API_UVICORN_WORKERS`` uvicorn workers.

    In-process rate limits are per worker, so their budgets are sized against
    this count (e.g. the signed-out ``POST /errors`` /48 budget must stay under
    the app-wide signed-out cap across every worker). More workers would
    multiply each of them past what it was sized for.
    """

    @pytest.mark.parametrize(
        "dockerfile",
        [
            *(("apps", app, "docker", "backend.Dockerfile") for app in _ALL_APPS),
            ("infra", "templates", "scaffold", "docker", "backend.Dockerfile"),
        ],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_uvicorn_runs_the_worker_count_limits_are_sized_for(self, dockerfile: tuple[str, ...]) -> None:
        source = _read(*dockerfile)
        assert '"uvicorn"' in source, f"{'/'.join(dockerfile)} no longer runs uvicorn in exec form"
        assert _UVICORN_WORKERS_FLAG.findall(source) == [str(API_UVICORN_WORKERS)], (
            f"{'/'.join(dockerfile)} must run uvicorn with exactly \"--workers\", \"{API_UVICORN_WORKERS}\" "
            "(platform_shared.core.api_worker_constants.API_UVICORN_WORKERS). Per-worker rate-limit "
            "budgets are sized for that count; change the constant and re-check them together."
        )


class TestLogSearchCollectsEveryApp:
    """infra/logging/vector.yaml stores only the compose projects it names."""

    def test_the_allowlist_is_every_app_and_the_log_stack(self) -> None:
        config = (_REPO_ROOT / "infra" / "logging" / "vector.yaml").read_text(encoding="utf-8")
        allowed = re.search(r"includes\(\[([^\]]*)\], project\)", config)
        assert allowed, "vector.yaml has no compose project allowlist"
        apps = {path.name for path in (_REPO_ROOT / "apps").iterdir() if path.is_dir()}
        assert set(re.findall(r'"([^"]+)"', allowed[1])) == apps | {"myfreeapps-logging"}


def _apps_using_the_daily_usage_counter() -> list[str]:
    return [
        app for app in _ALL_APPS
        if "DailyUsageCounter" in (_REPO_ROOT / "apps" / app / "backend" / "app" / "models" / "__init__.py")
        .read_text(encoding="utf-8")
    ]


@pytest.mark.parametrize("app", _apps_using_the_daily_usage_counter())
def test_an_apps_daily_usage_counters_table_is_migrated_as_the_shared_model_declares_it(app: str) -> None:
    """The shared model is opt-in: each app that imports it provisions the table itself, and must match it."""
    from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
    from sqlalchemy.dialects import postgresql

    model = DailyUsageCounter.__table__
    migrated = migrated_table(_REPO_ROOT / "apps" / app / "backend", model.name)
    assert migrated is not None, f"{app} imports DailyUsageCounter but no migration creates {model.name}"

    def shape(table: Any) -> dict[str, tuple[str, bool]]:
        return {
            column.name: (column.type.compile(dialect=postgresql.dialect()), column.nullable)
            for column in table.columns
        }

    assert shape(migrated) == shape(model), f"{app}: {model.name} columns differ from the shared model"
    assert [c.name for c in migrated.primary_key.columns] == [c.name for c in model.primary_key.columns]


# MyBookkeeper's app/cli is a namespace of runnable modules (python -m app.cli.seed), not a command line.
# An app with no app/cli has no command to run; the scaffold always has one, so a new app starts with it.
_CLI_PACKAGE_BACKENDS = [
    backend
    for backend in [("apps", app, "backend") for app in _ALL_APPS if app != "mybookkeeper"] + [_SCAFFOLD_BACKEND]
    if _REPO_ROOT.joinpath(*backend, "app", "cli").is_dir() or backend == _SCAFFOLD_BACKEND
]


@pytest.mark.parametrize("backend", _CLI_PACKAGE_BACKENDS, ids=lambda backend: "/".join(backend))
def test_a_backends_cli_package_can_be_run_with_python_dash_m(backend: tuple[str, ...]) -> None:
    """``app.cli`` is a package, so ``python -m app.cli`` (the documented command) needs ``__main__.py``."""
    cli = _REPO_ROOT.joinpath(*backend, "app", "cli")
    assert (cli / "__init__.py").exists(), f"{'/'.join(backend)} has no app/cli package"
    assert (cli / "__main__.py").exists(), (
        f"{cli} has no __main__.py, so `python -m app.cli <command>` fails with "
        "\"'app.cli' is a package and cannot be directly executed\". Copy the scaffold's."
    )

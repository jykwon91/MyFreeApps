"""Tier 3 — render per-app infra files from Jinja templates.

Templates live in `infra/templates/`. Per-app config in `apps/<slug>/app.yaml`.
Rendered output is checked in alongside the template — the templates are the
source of truth; the conformance test in
`tests/test_conformance_edge.py::TestInfraTemplateDrift` diffs rendered output
vs checked-in to surface drift.

CLI:
    python -m platform_shared.infra.render --app <slug>           # render + write
    python -m platform_shared.infra.render --app <slug> --check   # diff vs disk
    python -m platform_shared.infra.render --all                  # render every app + the scaffold's index.html
    python -m platform_shared.infra.render --all --check          # check every app

The renderer never runs inside a request handler — only from CI, tests, or the
future scaffolder CLI. `jinja2` and `PyYAML` are dev-only deps of
platform_shared for that reason.

app.yaml keys
-------------
Standard keys (required):
  app_slug          str   Lowercase slug matching the apps/<slug>/ directory.
  app_display_name  str   Human-readable display name, e.g. "MyBookkeeper".
  api_port          int   Uvicorn port inside the container, e.g. 8000.
  caddy_host_port   int   Host-side port Caddy listens on, e.g. 8094.
  node_version      str   Node major version for the Vite build stage, e.g. "22".
  postgres_image    str   Docker Hub postgres image + tag.
  csp               str   Full Content-Security-Policy header value.
  env_seed_command  str   Shell snippet shown in the deploy workflow on missing .env.

Boolean flags (optional, all default false/disabled when absent):
  has_minio_subdomain     bool   True when the app uses a storage.{$DOMAIN} subdomain
                                 fronted by MinIO (adds the @storage handle block).
  joins_minio_network     bool   True when docker-compose joins the shared minio network.
  block_api_docs          bool   True to serve 404 for /api/docs* in the Caddyfile.
  include_bundle_tripwire bool   True to enable the post-deploy bundle freshness check.
  automated_deploy        bool   True (default) to deploy automatically once a merged
                                 pull request that passed CI is on main (workflow_run
                                 trigger). False also leaves the push trigger out of
                                 the app's rendered CI: nothing follows that run.
  registry_images         bool   Must be true: images are built in CI and pushed to GHCR,
                                 and the VPS only pulls them. An on-VPS build would
                                 read its build context from the shared /srv/myfreeapps
                                 checkout, not the commit the app's CI passed, so
                                 render refuses anything else.
  backup                  bool   False only for an app that isn't deployed: infra/backup/
                                 then expects no backups of it. Default true.
  serve_only_build_arg    bool   True (MGA only) to wire the VITE_SERVE_ONLY build arg.
  discord_activity        bool   True to let Discord iframe the SPA as an Activity.
                                 Non-minio Caddyfile branch only. The SPA handler gets
                                 ``csp`` with ``frame-ancestors`` swapped for
                                 ``DISCORD_ACTIVITY_FRAME_ANCESTORS`` (and no
                                 X-Frame-Options); the API handler keeps XFO DENY + the
                                 app's ``csp``. Apps without the flag render unchanged.
  rendered_ci             bool   True when the app's pull-request CI workflow
                                 (ci-<slug>.yml: backend deps and tests, frontend build,
                                 lint and tests, mocked layout E2E, caddy image) is
                                 rendered from ci.yml.j2. New apps get it. The apps
                                 whose CI has jobs of its own (MyBookkeeper, MyJobHunter,
                                 MyGamingAssistant, MyLanguageTutor) leave it off and keep
                                 a hand-written workflow. The API-client check follows the
                                 app's api-client/ directory, and the mobile carve-out from
                                 ``mobile``.
  mobile                  bool   True when apps/<slug>/mobile exists. Renders the app's
                                 mobile CI workflow and turns on the screen map check
                                 (see platform_shared.infra.screen_map). Set by
                                 platform_shared.infra.new_mobile.
  mobile_sign_in          bool   False for a phone app with no sign-in (MGA: a public
                                 read-only library). Default true. Only with ``mobile:
                                 true``. Without sign-in the backend needs no
                                 /auth/mobile routes (test_conformance_client_errors.py).
  mobile_release          bool   True to ship the phone app to installed store copies:
                                 renders mobile-update-<slug>.yml (EAS Update over the
                                 air, once the merged PR's mobile CI passed, refused when the
                                 native fingerprint differs from the store build) and
                                 mobile-release-<slug>.yml (manual store build + submit).
                                 Only with ``mobile: true``. The app then needs
                                 expo-updates, ``runtimeVersion`` policy fingerprint,
                                 ``updates.url`` and the eas.json channels
                                 (test_conformance_mobile_release.py::TestMobileReleaseConfigured).
  automated_mobile_update bool   True (default) to publish an update on its own after each
                                 main commit that passed the app's mobile CI (workflow_run
                                 trigger). False renders mobile-update-<slug>.yml with only
                                 the manual trigger: use it until the first store build
                                 exists, since the fingerprint gate refuses every automatic
                                 run before then. Only with ``mobile_release: true``.

Permissions-Policy (optional):
  permissions_policy_self  list[str]   Features to allow for the app's own origin.
                                       Default: empty list (all features denied).
                                       Example: [microphone] for a voice app.

                           The full policy header is computed by ``_build_permissions_policy``
                           from the canonical feature order below. Every feature not listed in
                           ``permissions_policy_self`` is emitted as ``feature=()``;  listed
                           features are emitted as ``feature=(self)``. Unknown feature names
                           raise ``ValueError`` so typos are caught at render time. The
                           computed value is injected into the Jinja context as
                           ``{{ permissions_policy }}`` and used in both branches of
                           ``infra/templates/Caddyfile.docker.j2``.

Request body cap (optional):
  request_body_max_size  str   Caddy ``request_body max_size`` for the app's edge, in
                               Caddy's decimal units (``16MB``). Default ``30MB``. Set it
                               to the app's largest legitimate body plus multipart overhead
                               when that is well under the default.

Computed keys (not set in app.yaml):
  has_client_errors            bool  True when the app has ``app/api/client_errors.py``
                                     (``POST /errors``). The Caddyfile then caps
                                     ``/api/errors`` bodies at ``client_errors_body_max_size``.
  client_errors_body_max_size  str   ``CLIENT_ERROR_BODY_MAX_SIZE`` from
                                     ``platform_shared.core.client_error_constants``.

Other keys:
  workers               list   Worker definitions, each with ``name`` and ``command``,
                               and optionally ``healthcheck`` (mapping: ``heartbeat_path`` +
                               ``heartbeat_max_age_seconds``, optional timings; the
                               rendered test is a shell age check on that file, never
                               a Python launch; validated by
                               ``worker_healthcheck.normalize_worker_healthcheck``). A
                               worker with a healthcheck gets one in docker-compose.yml,
                               and the deploy workflow waits for it to report healthy
                               (so a crash-looping worker fails the deploy instead of
                               restarting unseen). Optional ``mem_limit`` overrides
                               the 512m worker default. Optional ``stop_grace_period``
                               (duration string; validated by
                               ``worker_stop_grace_period``) overrides compose's 10s
                               SIGTERM-to-SIGKILL wait.
  drain_on_shutdown     bool   True when the api drains tracked background tasks at shutdown
                               (every app on create_app_lifespan). Gives the api service a
                               ``stop_grace_period`` derived from
                               ``platform_shared.core.tracked_task_constants`` so docker
                               does not SIGKILL it mid-drain. Absent/false = compose default.
  post_deploy_commands  list   Shell commands run in-container after ``alembic upgrade head``.
"""

from __future__ import annotations

import argparse
import difflib
import re
import sys
from pathlib import Path
from typing import Any

import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined

from platform_shared.core.client_error_constants import CLIENT_ERROR_BODY_MAX_SIZE
from platform_shared.core.tracked_task_constants import API_STOP_GRACE_PERIOD_SECONDS
from platform_shared.infra.theme_bootstrap import render_index_html
from platform_shared.infra.worker_healthcheck import normalize_worker_healthcheck
from platform_shared.infra.worker_stop_grace_period import validate_worker_stop_grace_period


DEFAULT_REQUEST_BODY_MAX_SIZE = "30MB"

# Canonical feature order for the Permissions-Policy header.  This list is the
# single source of truth — the order matches what was previously hardcoded in
# Caddyfile.docker.j2.  Add new features here (at the end) to keep the header
# stable across re-renders.
_PERMISSIONS_POLICY_FEATURES: tuple[str, ...] = (
    "accelerometer",
    "camera",
    "geolocation",
    "gyroscope",
    "magnetometer",
    "microphone",
    "payment",
    "usb",
    "interest-cohort",
    "browsing-topics",
)


def _build_permissions_policy(self_allow: list[str]) -> str:
    """Build the Permissions-Policy header value.

    Each feature in ``_PERMISSIONS_POLICY_FEATURES`` is emitted as
    ``feature=(self)`` when it appears in ``self_allow``, or ``feature=()``
    otherwise.  Unknown feature names in ``self_allow`` raise ``ValueError``
    so typos are caught at render time rather than silently shipped.

    Args:
        self_allow: Feature names to grant ``(self)`` permission.  Empty list
                    (the default) denies all features.

    Returns:
        A ready-to-embed header value string, e.g.
        ``"accelerometer=(), ..., microphone=(self), ..."``.

    Raises:
        ValueError: If any name in ``self_allow`` is not in
                    ``_PERMISSIONS_POLICY_FEATURES``.
    """
    known = set(_PERMISSIONS_POLICY_FEATURES)
    unknown = set(self_allow) - known
    if unknown:
        sorted_unknown = ", ".join(sorted(unknown))
        sorted_known = ", ".join(_PERMISSIONS_POLICY_FEATURES)
        raise ValueError(
            f"permissions_policy_self contains unknown feature(s): {sorted_unknown}. "
            f"Allowed features: {sorted_known}"
        )
    self_set = set(self_allow)
    parts = [
        f"{feature}=(self)" if feature in self_set else f"{feature}=()"
        for feature in _PERMISSIONS_POLICY_FEATURES
    ]
    return ", ".join(parts)


# Origins allowed to frame the SPA of an app with ``discord_activity: true``.
# Discord serves an Activity from https://<client_id>.discordsays.com, iframed
# by the web + desktop clients on discord.com (stable / ptb / canary are all
# *.discord.com; discordapp.com is the legacy alias the Embedded App SDK still
# accepts messages from) and hosted under *.discordsays.com on mobile.
DISCORD_ACTIVITY_FRAME_ANCESTORS: tuple[str, ...] = (
    "https://discord.com",
    "https://*.discord.com",
    "https://discordapp.com",
    "https://*.discordapp.com",
    "https://*.discordsays.com",
)

_FRAME_ANCESTORS_DIRECTIVE = re.compile(r"(?<![\w-])frame-ancestors(?![\w-])[^;]*")


def _build_discord_activity_csp(csp: str) -> str:
    """Return ``csp`` with ``frame-ancestors`` admitting Discord's Activity host only.

    The existing ``frame-ancestors`` directive is replaced in place — or one is
    appended when the policy has none — and every other byte is left alone, so
    inline-script hashes in ``script-src`` stay valid.

    Raises:
        ValueError: ``csp`` is empty or declares ``frame-ancestors`` twice.
    """
    if not csp.strip():
        raise ValueError("discord_activity needs the app's `csp` to derive the SPA policy from")
    directive = "frame-ancestors " + " ".join(DISCORD_ACTIVITY_FRAME_ANCESTORS)
    matches = _FRAME_ANCESTORS_DIRECTIVE.findall(csp)
    if len(matches) > 1:
        raise ValueError("csp declares frame-ancestors more than once")
    if not matches:
        return f"{csp.rstrip().rstrip(';').rstrip()}; {directive}"
    return _FRAME_ANCESTORS_DIRECTIVE.sub(lambda _match: directive, csp, count=1)


def _apply_discord_activity(ctx: dict[str, Any]) -> None:
    """Normalise the ``discord_activity`` flag and derive ``discord_activity_csp``."""
    enabled = ctx.get("discord_activity", False)
    if not isinstance(enabled, bool):
        raise ValueError(f"discord_activity must be true/false, got {enabled!r}")
    ctx["discord_activity"] = enabled
    if not enabled:
        return
    if ctx.get("has_minio_subdomain"):
        raise ValueError(
            "discord_activity is only implemented for the non-minio Caddyfile "
            "branch (has_minio_subdomain: false)"
        )
    ctx["discord_activity_csp"] = _build_discord_activity_csp(str(ctx.get("csp") or ""))


# Each entry maps a template path (relative to infra/templates/) to its
# rendered destination (relative to the monorepo root). `{app_slug}` is
# expanded per app at render time.
TEMPLATE_MAP: list[tuple[str, str]] = [
    ("docker/caddy.Dockerfile.j2", "apps/{app_slug}/docker/caddy.Dockerfile"),
    ("Caddyfile.docker.j2", "apps/{app_slug}/docker/Caddyfile.docker"),
    ("docker-compose.yml.j2", "apps/{app_slug}/docker-compose.yml"),
    (".github/workflows/deploy.yml.j2", ".github/workflows/deploy-{app_slug}.yml"),
]

# Same shape as TEMPLATE_MAP, rendered only for apps with `rendered_ci: true`.
CI_TEMPLATE_MAP: list[tuple[str, str]] = [
    (".github/workflows/ci.yml.j2", ".github/workflows/ci-{app_slug}.yml"),
]

# Same shape as TEMPLATE_MAP, rendered only for apps with `mobile: true`.
MOBILE_TEMPLATE_MAP: list[tuple[str, str]] = [
    (".github/workflows/ci-mobile.yml.j2", ".github/workflows/ci-mobile-{app_slug}.yml"),
]

# Same shape as TEMPLATE_MAP, rendered only for apps with `mobile_release: true`.
MOBILE_RELEASE_TEMPLATE_MAP: list[tuple[str, str]] = [
    (".github/workflows/mobile-update.yml.j2", ".github/workflows/mobile-update-{app_slug}.yml"),
    (".github/workflows/mobile-release.yml.j2", ".github/workflows/mobile-release-{app_slug}.yml"),
]


SCAFFOLD_INDEX_HTML = "infra/templates/scaffold/frontend/index.html"


def _repo_root() -> Path:
    """Return the monorepo root (the dir containing `infra/`, `apps/`, `.github/`)."""
    here = Path(__file__).resolve()
    # platform_shared/infra/render.py → up 4 = monorepo root
    return here.parents[4]


def has_rendered_ci(config: dict[str, Any]) -> bool:
    """Read the ``rendered_ci`` flag. Absent means false; anything but a bool is a typo."""
    enabled = config.get("rendered_ci", False)
    if not isinstance(enabled, bool):
        raise ValueError(f"rendered_ci must be true/false, got {enabled!r}")
    return enabled


def is_mobile_app(config: dict[str, Any]) -> bool:
    """Read the ``mobile`` flag. Absent means false; anything but a bool is a typo."""
    enabled = config.get("mobile", False)
    if not isinstance(enabled, bool):
        raise ValueError(f"mobile must be true/false, got {enabled!r}")
    return enabled


def has_phone_sign_in(config: dict[str, Any]) -> bool:
    """Whether the app's phone app signs in: ``mobile`` and ``mobile_sign_in``, which defaults to true."""
    enabled = config.get("mobile_sign_in", True)
    if not isinstance(enabled, bool):
        raise ValueError(f"mobile_sign_in must be true/false, got {enabled!r}")
    if "mobile_sign_in" in config and not is_mobile_app(config):
        raise ValueError("mobile_sign_in is only for an app with mobile: true")
    return is_mobile_app(config) and enabled


def has_mobile_release(config: dict[str, Any]) -> bool:
    """Read the ``mobile_release`` flag. Absent means false; it needs ``mobile: true``."""
    enabled = config.get("mobile_release", False)
    if not isinstance(enabled, bool):
        raise ValueError(f"mobile_release must be true/false, got {enabled!r}")
    if enabled and not is_mobile_app(config):
        raise ValueError("mobile_release is only for an app with mobile: true")
    return enabled


def has_automated_mobile_update(config: dict[str, Any]) -> bool:
    """Read ``automated_mobile_update``: true when absent; false needs ``mobile_release: true``."""
    enabled = config.get("automated_mobile_update", True)
    if not isinstance(enabled, bool):
        raise ValueError(f"automated_mobile_update must be true/false, got {enabled!r}")
    if "automated_mobile_update" in config and not has_mobile_release(config):
        raise ValueError("automated_mobile_update is only for an app with mobile_release: true")
    return enabled


def _load_app_config(repo_root: Path, app_slug: str) -> dict[str, Any]:
    path = repo_root / "apps" / app_slug / "app.yaml"
    if not path.exists():
        raise FileNotFoundError(f"No app.yaml for '{app_slug}' at {path}")
    with path.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    if not isinstance(data, dict):
        raise ValueError(f"app.yaml at {path} must be a mapping, got {type(data)}")
    if data.get("app_slug") != app_slug:
        raise ValueError(
            f"app.yaml at {path} has app_slug={data.get('app_slug')!r} but file is in apps/{app_slug}/"
        )
    return data


def _list_apps(repo_root: Path) -> list[str]:
    apps_dir = repo_root / "apps"
    return sorted(p.parent.name for p in apps_dir.glob("*/app.yaml"))


def _normalize(text: str) -> str:
    """Force LF line endings + ensure trailing newline. Matches how git stores text."""
    text = text.replace("\r\n", "\n")
    if not text.endswith("\n"):
        text = text + "\n"
    return text


def _render_one(env: Environment, template_rel: str, ctx: dict[str, Any]) -> str:
    tmpl = env.get_template(template_rel)
    return _normalize(tmpl.render(**ctx))


def render_app(repo_root: Path, app_slug: str, *, write: bool) -> dict[str, tuple[str, str]]:
    """Render every template for one app.

    Returns a mapping of dest_path → (rendered_text, current_text_or_empty).
    When ``write`` is True, the file is also written to disk.
    """
    ctx = _load_app_config(repo_root, app_slug)
    if ctx.get("registry_images") is not True:
        raise ValueError(
            f"{app_slug}: registry_images must be true. Deploys pull prebuilt images; "
            "an on-VPS build would read its build context from the shared checkout, "
            "not the commit the app's CI passed."
        )

    # Compute the Permissions-Policy header value from the app's opt-in list and
    # inject it so templates can reference {{ permissions_policy }} directly.
    permissions_policy_self: list[str] = ctx.get("permissions_policy_self") or []
    ctx["permissions_policy"] = _build_permissions_policy(permissions_policy_self)
    ctx.setdefault("request_body_max_size", DEFAULT_REQUEST_BODY_MAX_SIZE)
    _apply_discord_activity(ctx)
    for worker in ctx.get("workers") or []:
        if "healthcheck" in worker:
            worker["healthcheck"] = normalize_worker_healthcheck(
                worker["name"], worker["healthcheck"],
            )
        if "stop_grace_period" in worker:
            worker["stop_grace_period"] = validate_worker_stop_grace_period(
                worker["name"], worker["stop_grace_period"],
            )
    # The web image builds from a subset of the workspace, so it has to copy this.
    ctx["api_stop_grace_period"] = f"{API_STOP_GRACE_PERIOD_SECONDS}s"
    ctx["has_api_client"] = (repo_root / "apps" / app_slug / "api-client" / "package.json").is_file()
    # Apps that mount the shared ``POST /errors`` get its own body cap at the edge.
    ctx["has_client_errors"] = (repo_root / "apps" / app_slug / "backend" / "app" / "api" / "client_errors.py").is_file()
    ctx["client_errors_body_max_size"] = CLIENT_ERROR_BODY_MAX_SIZE
    ctx["automated_mobile_update"] = has_automated_mobile_update(ctx)

    env = Environment(
        loader=FileSystemLoader(str(repo_root / "infra" / "templates")),
        undefined=StrictUndefined,
        keep_trailing_newline=True,
        autoescape=False,
    )

    results: dict[str, tuple[str, str]] = {}
    has_phone_sign_in(ctx)  # Validates mobile_sign_in where it's documented.
    template_map = (
        TEMPLATE_MAP
        + (CI_TEMPLATE_MAP if has_rendered_ci(ctx) else [])
        + (MOBILE_TEMPLATE_MAP if is_mobile_app(ctx) else [])
        + (MOBILE_RELEASE_TEMPLATE_MAP if has_mobile_release(ctx) else [])
    )
    for tmpl_rel, dest_pattern in template_map:
        dest_rel = dest_pattern.format(app_slug=app_slug)
        dest = repo_root / dest_rel
        rendered = _render_one(env, tmpl_rel, ctx)
        current = ""
        if dest.exists():
            current = _normalize(dest.read_text(encoding="utf-8"))
        if write:
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(rendered, encoding="utf-8", newline="\n")
        results[dest_rel] = (rendered, current)
    # The app's own index.html carries the theme-bootstrap script from its single source.
    index_rel = f"apps/{app_slug}/frontend/index.html"
    results[index_rel] = render_index_html(repo_root / index_rel, repo_root, write=write)
    return results


def diff_app(repo_root: Path, app_slug: str) -> list[str]:
    """Return a list of unified-diff blocks (one per drifted file). Empty = clean."""
    results = render_app(repo_root, app_slug, write=False)
    diffs: list[str] = []
    for dest_rel, (rendered, current) in results.items():
        if rendered == current:
            continue
        block = "\n".join(
            difflib.unified_diff(
                current.splitlines(),
                rendered.splitlines(),
                fromfile=f"a/{dest_rel}",
                tofile=f"b/{dest_rel}",
                lineterm="",
            )
        )
        diffs.append(block)
    return diffs


def _cli() -> int:
    parser = argparse.ArgumentParser(prog="platform_shared.infra.render")
    g = parser.add_mutually_exclusive_group(required=True)
    g.add_argument("--app", help="App slug (matches apps/<slug>/app.yaml)")
    g.add_argument("--all", action="store_true", help="Render every app under apps/")
    parser.add_argument(
        "--check", action="store_true",
        help="Don't write; diff rendered output vs checked-in files. Exit non-zero on drift.",
    )
    args = parser.parse_args()

    repo_root = _repo_root()
    slugs = _list_apps(repo_root) if args.all else [args.app]
    # The scaffold's index.html is the template new apps start from, so `--all` keeps it in step too.
    scaffold_index = repo_root / SCAFFOLD_INDEX_HTML if args.all else None

    if args.check:
        any_drift = False
        if scaffold_index is not None:
            rendered, current = render_index_html(scaffold_index, repo_root, write=False)
            if rendered != current:
                any_drift = True
                print(f"DRIFT in {SCAFFOLD_INDEX_HTML} -- run render --all.", file=sys.stderr)
        for slug in slugs:
            diffs = diff_app(repo_root, slug)
            if diffs:
                any_drift = True
                print(f"DRIFT in app '{slug}':", file=sys.stderr)
                for block in diffs:
                    print(block, file=sys.stderr)
                    print(file=sys.stderr)
        return 1 if any_drift else 0

    if scaffold_index is not None:
        render_index_html(scaffold_index, repo_root, write=True)
    for slug in slugs:
        render_app(repo_root, slug, write=True)
        print(f"Rendered: {slug}")
    return 0


if __name__ == "__main__":
    sys.exit(_cli())

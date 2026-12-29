"""Conformance: request-body, shutdown-drain, worker-count and container limits agree across the app, its image and the edge."""
from __future__ import annotations

import re

import pytest
import yaml
from platform_shared.core.api_worker_constants import API_UVICORN_WORKERS
from platform_shared.core.json_body_constants import JSON_BODY_MAX_BYTES
from platform_shared.core.tracked_task_constants import (
    API_STOP_GRACE_PERIOD_SECONDS,
    SHUTDOWN_DRAIN_TIMEOUT_SECONDS,
    SHUTDOWN_MARGIN_SECONDS,
    UVICORN_GRACEFUL_SHUTDOWN_SECONDS,
)

from tests.conformance_support import _ALL_APPS, _CADDY_MAX_SIZE, _CADDY_UNIT_BYTES, _REPO_ROOT, _read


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

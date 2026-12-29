"""Conformance: transparency and support pages are mounted and linked, and client limits match the server's."""
from __future__ import annotations

import re

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _read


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

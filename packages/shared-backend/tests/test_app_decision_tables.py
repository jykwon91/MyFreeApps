"""A new app is missing from a per-app decision table: one message naming every table to add it to.

The app lists in the conformance tests are discovered from `apps/*/app.yaml`. What stays hand-written
is a *decision* per app (does it need an Anthropic key at boot, which limiters does it charge, which
opt-outs it takes), and each such table has to name every app. Without this, a new app fails one
KeyError per table, one at a time.
"""

from __future__ import annotations

from platform_shared.infra import render as _render

from tests.conformance_support import _REPO_ROOT
from tests.test_conformance_accounts import (
    _EXPLICIT_ENVIRONMENT_EXEMPT,
    _PASSWORD_RESET_HOOK_EXEMPT,
)
from tests.test_conformance_app_pages import (
    _SUPPORT_LINK_FILE,
    _SUPPORT_ROUTING_FILE,
)
from tests.test_conformance_boot_guards import (
    _ANTHROPIC_REQUIRED,
    _LEGACY_AUDIT_REGISTRY_APPS,
    _SENTRY_EXEMPT,
)
from tests.test_conformance_client_errors import _OPTIONAL_SIGN_IN_ROUTES
from tests.test_conformance_deploy_config import _POST_DEPLOY_APPS
from tests.test_conformance_deploy_gate import _NO_AUTO_DEPLOY
from tests.test_conformance_edge import (
    _BODY_LIMITED_APPS,
    _FOCUS_LISTENERS_PENDING,
)
from tests.test_conformance_limiters import _TWO_TIER_LIMITERS
from tests.test_conformance_runtime_limits import _SHUTDOWN_DRAIN_EXEMPT
from tests.test_conformance_web_bundle import _SERVE_ONLY_BUNDLE_APPS

_ALL_APPS = set(_render._list_apps(_REPO_ROOT))


def test_every_app_is_in_every_decision_table() -> None:
    tables = {
        "_ANTHROPIC_REQUIRED": set(_ANTHROPIC_REQUIRED) - {"scaffold"},
        "_TWO_TIER_LIMITERS": set(_TWO_TIER_LIMITERS) - {"scaffold"},
    }
    missing = {name: sorted(_ALL_APPS - apps) for name, apps in tables.items() if _ALL_APPS - apps}
    stale = {name: sorted(apps - _ALL_APPS) for name, apps in tables.items() if apps - _ALL_APPS}
    assert not missing, f"packages/shared-backend/tests/ (the test_conformance_*.py module that owns the table): add the app to {missing}"
    assert not stale, f"these tables name an app that no longer exists: {stale}"


def test_no_opt_out_list_names_an_app_that_no_longer_exists() -> None:
    opt_outs = {
        "_SENTRY_EXEMPT": set(_SENTRY_EXEMPT),
        "_BODY_LIMITED_APPS": set(_BODY_LIMITED_APPS),
        "_SERVE_ONLY_BUNDLE_APPS": set(_SERVE_ONLY_BUNDLE_APPS),
        "_FOCUS_LISTENERS_PENDING": set(_FOCUS_LISTENERS_PENDING),
        "_POST_DEPLOY_APPS": set(_POST_DEPLOY_APPS),
        "_NO_AUTO_DEPLOY": set(_NO_AUTO_DEPLOY),
        "_EXPLICIT_ENVIRONMENT_EXEMPT": set(_EXPLICIT_ENVIRONMENT_EXEMPT),
        "_PASSWORD_RESET_HOOK_EXEMPT": set(_PASSWORD_RESET_HOOK_EXEMPT),
        "_SHUTDOWN_DRAIN_EXEMPT": set(_SHUTDOWN_DRAIN_EXEMPT),
        "_LEGACY_AUDIT_REGISTRY_APPS": set(_LEGACY_AUDIT_REGISTRY_APPS),
        "_OPTIONAL_SIGN_IN_ROUTES": set(_OPTIONAL_SIGN_IN_ROUTES),
    }
    stale = {name: sorted(apps - _ALL_APPS) for name, apps in opt_outs.items() if apps - _ALL_APPS}
    assert not stale, f"these opt-out lists in the test_conformance_*.py modules name an app that no longer exists: {stale}"


def test_every_app_has_a_support_routing_and_login_file() -> None:
    absent = [
        str(path)
        for table in (_SUPPORT_ROUTING_FILE, _SUPPORT_LINK_FILE)
        for app, parts in table.items()
        if not (path := _REPO_ROOT.joinpath("apps", app, *parts)).exists()
    ]
    assert not absent, f"no routing or Login file at: {absent}"

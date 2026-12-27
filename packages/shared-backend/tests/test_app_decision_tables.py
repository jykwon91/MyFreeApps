"""A new app is missing from a per-app decision table: one message naming every table to add it to.

The app lists in the conformance tests are discovered from `apps/*/app.yaml`. What stays hand-written
is a *decision* per app (does it need an Anthropic key at boot, which limiters does it charge, which
opt-outs it takes), and each such table has to name every app. Without this, a new app fails one
KeyError per table, one at a time.
"""

from __future__ import annotations

from platform_shared.infra import render as _render

from tests.test_app_conformance import _ANTHROPIC_REQUIRED, _REPO_ROOT, _SUPPORT_LINK_FILE, _SUPPORT_ROUTING_FILE, _TWO_TIER_LIMITERS

_ALL_APPS = set(_render._list_apps(_REPO_ROOT))


def test_every_app_is_in_every_decision_table() -> None:
    tables = {
        "_ANTHROPIC_REQUIRED": set(_ANTHROPIC_REQUIRED) - {"scaffold"},
        "_TWO_TIER_LIMITERS": set(_TWO_TIER_LIMITERS) - {"scaffold"},
    }
    missing = {name: sorted(_ALL_APPS - apps) for name, apps in tables.items() if _ALL_APPS - apps}
    stale = {name: sorted(apps - _ALL_APPS) for name, apps in tables.items() if apps - _ALL_APPS}
    assert not missing, f"packages/shared-backend/tests/test_app_conformance.py: add the app to {missing}"
    assert not stale, f"these tables name an app that no longer exists: {stale}"


def test_every_app_has_a_support_routing_and_login_file() -> None:
    absent = [
        str(path)
        for table in (_SUPPORT_ROUTING_FILE, _SUPPORT_LINK_FILE)
        for app, parts in table.items()
        if not (path := _REPO_ROOT.joinpath("apps", app, *parts)).exists()
    ]
    assert not absent, f"no routing or Login file at: {absent}"

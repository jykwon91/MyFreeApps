"""Conformance: rate limiters key on the client network and every anonymous route is limited."""
from __future__ import annotations

import pytest

from tests.anonymous_route_walk_checks import runs_the_anonymous_route_probe, runs_the_anonymous_route_walk
from tests.network_limiter_scan import client_network_limiters, plain_limiters_on_a_network_key
from tests.raw_ip_limiter_keys import raw_ip_limiters_under
from tests.two_tier_limiter_checks import checked_two_tier_limiters
from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND, _read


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
    "myfoodlog": frozenset({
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

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_every_backend_probes_its_anonymous_routes(self, backend: tuple[str, ...]) -> None:
        """The walk reads the code; the probe sends a request to each route and checks what its limit does."""
        path = _REPO_ROOT.joinpath(*backend, "tests", "test_anonymous_routes_limited.py")
        assert path.is_file() and runs_the_anonymous_route_probe(path.read_text(encoding="utf-8")), (
            f"{'/'.join(backend)}/tests/test_anonymous_routes_limited.py must have an async test asserting "
            "await anonymous_route_probe_problems(app, ...) == [] (from platform_shared.testing.anonymous_route_probe)"
        )

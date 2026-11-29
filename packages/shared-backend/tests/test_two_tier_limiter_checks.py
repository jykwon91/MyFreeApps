"""The conformance reader finds the limiters an app's test checks are two-tier, and only those."""
from __future__ import annotations

import textwrap

from tests.two_tier_limiter_checks import checked_two_tier_limiters

_HELPER_IMPORT = "from platform_shared.testing.client_network_assertions import assert_client_network_limiters\n"


def _checked(source: str) -> set[tuple[str, str]]:
    return checked_two_tier_limiters(textwrap.dedent(source))


def test_limiters_are_resolved_through_their_imports() -> None:
    source = _HELPER_IMPORT + textwrap.dedent("""
        from app.api import admin_invites
        from app.core.rate_limit import login_limiter as login

        def test_two_tier() -> None:
            assert_client_network_limiters({"login": login, "invites": admin_invites._INVITE_INFO_LIMITER})
    """)
    assert _checked(source) == {
        ("app.core.rate_limit", "login_limiter"),
        ("app.api.admin_invites", "_INVITE_INFO_LIMITER"),
    }


def test_a_call_outside_a_test_function_does_not_count() -> None:
    source = _HELPER_IMPORT + textwrap.dedent("""
        from app.core.rate_limit import login_limiter

        def helper() -> None:
            assert_client_network_limiters({"login": login_limiter})
    """)
    assert _checked(source) == set()


def test_a_look_alike_helper_does_not_count() -> None:
    source = """
    from app.core.rate_limit import login_limiter

    def assert_client_network_limiters(limiters) -> None:
        pass

    def test_two_tier() -> None:
        assert_client_network_limiters({"login": login_limiter})
    """
    assert _checked(source) == set()


def test_a_limiter_that_is_only_imported_does_not_count() -> None:
    source = _HELPER_IMPORT + textwrap.dedent("""
        from app.core.rate_limit import login_limiter, totp_limiter

        def test_two_tier() -> None:
            assert_client_network_limiters({"login": login_limiter})
            totp_limiter.reset()
    """)
    assert _checked(source) == {("app.core.rate_limit", "login_limiter")}

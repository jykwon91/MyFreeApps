"""Per-client limits also cap the IPv6 /48, not just the /64."""
from __future__ import annotations

from platform_shared.testing.client_network_assertions import assert_client_network_limiters

from app.core import rate_limit
from app.core.rate_limit import login_limiter, totp_limiter


def test_the_sign_in_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "password_reset_limiter": rate_limit.password_reset_limiter,
            "password_reset_submit_limiter": rate_limit.password_reset_submit_limiter,
            "health_limiter": rate_limit.health_limiter,
            "email_verify_limiter": rate_limit.email_verify_limiter,
        },
    )

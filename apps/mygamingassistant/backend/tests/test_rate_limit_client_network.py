"""Sign-in limits and the public WoW limits key on the caller's network, not the raw address."""
from __future__ import annotations

from collections.abc import Iterator

import pytest

from platform_shared.core.client_network import client_network_key
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_64,
)
from platform_shared.testing.client_request import client_request

from app.api.wow_features import check_vote_ip_limit, vote_limiter
from app.core.rate_limit import login_limiter, totp_limiter


@pytest.fixture(autouse=True)
def _fresh_vote_limiter() -> Iterator[None]:
    vote_limiter.reset()
    yield
    vote_limiter.reset()


def test_the_sign_in_limits_also_cap_the_48() -> None:
    assert_client_network_limiters({"login_limiter": login_limiter, "totp_limiter": totp_limiter})


async def test_a_wow_limit_is_one_budget_per_ipv6_64() -> None:
    await assert_one_budget_per_ipv6_64(check_vote_ip_limit, vote_limiter.max_attempts)


def test_two_addresses_in_one_ipv6_64_share_a_key() -> None:
    first = client_network_key(client_request(forwarded_for="2001:db8:1:2::1"))
    second = client_network_key(client_request(forwarded_for="2001:db8:1:2:ffff::9"))
    assert first == second == "2001:db8:1:2::/64"


def test_ipv4_clients_keep_their_own_key() -> None:
    assert client_network_key(client_request(forwarded_for="198.51.100.4")) == "198.51.100.4"
    assert client_network_key(client_request(forwarded_for="198.51.100.5")) == "198.51.100.5"


def test_a_proxied_request_without_forwarding_keys_on_the_socket_peer() -> None:
    assert client_network_key(client_request(client_host="203.0.113.9")) == "203.0.113.9"

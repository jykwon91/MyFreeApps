"""``network_of``: the key a per-network rate limit uses."""
from __future__ import annotations

import pytest

from platform_shared.core.client_network import network_of


@pytest.mark.parametrize(
    ("ip", "expected"),
    [
        ("203.0.113.7", "203.0.113.7"),
        ("2001:db8:1:2::1", "2001:db8:1:2::/64"),
        ("2001:db8:1:2:ffff:ffff:ffff:ffff", "2001:db8:1:2::/64"),
        ("2001:DB8:1:3::1", "2001:db8:1:3::/64"),
        ("::ffff:203.0.113.7", "203.0.113.7"),
        ("unknown", "unknown"),
    ],
)
def test_the_network_of_an_address(ip: str, expected: str) -> None:
    assert network_of(ip, ipv6_prefix=64) == expected


def test_the_prefix_is_the_callers() -> None:
    assert network_of("2001:db8:1:2::1", ipv6_prefix=48) == "2001:db8:1::/48"

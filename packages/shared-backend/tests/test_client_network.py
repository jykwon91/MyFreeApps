"""``network_of`` and ``client_network_key``: the key every per-client rate limit uses."""
from __future__ import annotations

import pytest

from platform_shared.core.client_network import client_network_key, network_of
from platform_shared.testing.client_request import client_request as _request


@pytest.mark.parametrize(
    ("ip", "expected"),
    [
        ("203.0.113.7", "203.0.113.7"),
        ("2001:db8:1:2::1", "2001:db8:1:2::/64"),
        ("2001:db8:1:2:ffff:ffff:ffff:ffff", "2001:db8:1:2::/64"),
        ("2001:DB8:1:3::1", "2001:db8:1:3::/64"),
        ("::ffff:203.0.113.7", "203.0.113.7"),
        ("fe80::1%eth0", "fe80::/64"),
        ("unknown", "unknown"),
        ("", ""),
        ("not-an-ip", "not-an-ip"),
        ("203.0.113.7:443", "203.0.113.7:443"),
    ],
)
def test_the_network_of_an_address(ip: str, expected: str) -> None:
    assert network_of(ip, ipv6_prefix=64) == expected


def test_the_prefix_is_the_callers() -> None:
    assert network_of("2001:db8:1:2::1", ipv6_prefix=48) == "2001:db8:1::/48"


class TestClientNetworkKey:
    def test_an_ipv4_client_is_keyed_by_its_address(self) -> None:
        assert client_network_key(_request(forwarded_for="203.0.113.7")) == "203.0.113.7"

    def test_two_addresses_in_one_ipv6_64_share_a_key(self) -> None:
        first = client_network_key(_request(forwarded_for="2001:db8:1:2::1"))
        rotated = client_network_key(_request(forwarded_for="2001:db8:1:2:dead:beef:0:42"))
        assert first == rotated == "2001:db8:1:2::/64"

    def test_addresses_in_different_64s_get_different_keys(self) -> None:
        assert client_network_key(_request(forwarded_for="2001:db8:1:2::1")) != client_network_key(
            _request(forwarded_for="2001:db8:1:3::1"),
        )

    def test_an_ipv4_mapped_address_is_the_ipv4_client(self) -> None:
        assert client_network_key(_request(forwarded_for="::ffff:203.0.113.7")) == "203.0.113.7"

    def test_ipv4_clients_never_collapse_into_one_key(self) -> None:
        assert client_network_key(_request(forwarded_for="::ffff:203.0.113.7")) != client_network_key(
            _request(forwarded_for="::ffff:203.0.113.8"),
        )

    def test_the_first_forwarded_hop_is_the_client(self) -> None:
        request = _request(forwarded_for="2001:db8:1:2::9, 10.0.0.1")
        assert client_network_key(request) == "2001:db8:1:2::/64"

    def test_without_a_forwarded_header_the_socket_peer_is_used(self) -> None:
        assert client_network_key(_request(client_host="2001:db8:9:9::5")) == "2001:db8:9:9::/64"

    def test_a_forged_non_ip_header_falls_back_to_the_socket_peer(self) -> None:
        assert client_network_key(_request(forwarded_for="garbage", client_host="203.0.113.9")) == "203.0.113.9"

    def test_no_client_at_all_is_kept_as_unknown(self) -> None:
        assert client_network_key(_request(client_host=None)) == "unknown"

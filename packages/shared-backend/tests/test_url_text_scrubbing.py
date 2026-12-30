"""``url_text_scrubbing``: what a URL keeps of its path, query and fragment."""

from __future__ import annotations

from collections.abc import Iterator

import pytest

from platform_shared.core.url_text_scrubbing import (
    is_token_like,
    register_exact_path_hosts,
    scrub_path,
    scrub_url,
    scrub_urls_in_text,
)


@pytest.fixture(autouse=True)
def _no_exact_hosts() -> Iterator[None]:
    register_exact_path_hosts(())
    yield
    register_exact_path_hosts(())


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("https://www.vrbo.com/icalendar/Zk3mQ9vTn2LpX7wRb4HsYa8D.ics", "https://www.vrbo.com/icalendar/{redacted}.ics"),
        ("https://x.example.com/a/0d6f2c1e-6c0b-4f55-9a52-2a3c1f0f7b11/b", "https://x.example.com/a/{redacted}/b"),
        ("https://x.example.com/feeds/a8K2m9Qx", "https://x.example.com/feeds/{redacted}"),
        ("https://x.example.com:8443/api/v1/jobs/12345678", "https://x.example.com:8443/api/v1/jobs/12345678"),
        ("https://x.example.com/jobs/senior-oncology-nurse-austin-2024", "https://x.example.com/jobs/senior-oncology-nurse-austin-2024"),
        ("https://x.example.com/search?zip_code=78701&q=nurse", "https://x.example.com/search?zip_code=[Filtered]&q=[Filtered]"),
        ("https://x.example.com/search?zip_code=%5BFiltered%5D", "https://x.example.com/search?zip_code=[Filtered]"),
        ("https://x.example.com/search?abc123def", "https://x.example.com/search?[Filtered]"),
        ("https://x.example.com/job/42#applicant-jane-doe", "https://x.example.com/job/42"),
        ("https://user:hunter2@x.example.com/p", "https://x.example.com/p"),
        ("https://x.example.com/{redacted}.ics?a=[Filtered]", "https://x.example.com/{redacted}.ics?a=[Filtered]"),
    ],
)
def test_a_url_keeps_its_host_and_literal_path_and_loses_the_rest(url: str, expected: str) -> None:
    assert scrub_url(url) == expected


def test_a_url_that_cannot_be_parsed_keeps_nothing() -> None:
    assert scrub_url("https://[broken/path?token=abc") == "https://[Filtered]"


def test_a_jwt_in_a_path_is_replaced_piece_by_piece() -> None:
    assert scrub_path("/cb/aaaaaaaaaaaaaaaa1.bbbbbbbbbbbbbbbb2.cccccccccccccccc3") == "/cb/{redacted}.{redacted}.{redacted}"


@pytest.mark.parametrize("word", ["icalendar", "organizations", "v1beta1", "2024-05-12", "report", "{token}", "ics", ""])
def test_ordinary_segments_are_not_token_like(word: str) -> None:
    assert not is_token_like(word)


def test_urls_inside_text_are_reduced_and_the_text_around_them_is_kept() -> None:
    text = "Client error '404' for url 'https://h.example.com/ical/Zk3mQ9vTn2LpX7wRb4HsYa8D.ics?q=nurse#f'. Retry (https://h.example.com/a?b=1)."
    assert scrub_urls_in_text(text) == (
        "Client error '404' for url 'https://h.example.com/ical/{redacted}.ics?q=[Filtered]'. Retry (https://h.example.com/a?b=[Filtered])."
    )


def test_text_without_a_url_is_returned_as_it_is() -> None:
    assert scrub_urls_in_text("no link here, only /ical/Zk3mQ9vTn2LpX7wRb4HsYa8D") == "no link here, only /ical/Zk3mQ9vTn2LpX7wRb4HsYa8D"


def test_a_registered_host_keeps_its_exact_path_but_not_its_query_or_fragment() -> None:
    register_exact_path_hosts(["API.Example.com"])
    url = "https://api.example.com:443/orgs/Zk3mQ9vTn2LpX7wRb4HsYa8D/items?q=x#frag"
    assert scrub_url(url) == "https://api.example.com:443/orgs/Zk3mQ9vTn2LpX7wRb4HsYa8D/items?q=[Filtered]"
    assert scrub_url("https://other.example.com/Zk3mQ9vTn2LpX7wRb4HsYa8D") == "https://other.example.com/{redacted}"

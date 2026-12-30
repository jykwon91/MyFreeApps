"""``url_text_scrubbing``: what a URL keeps of its path, query and fragment."""

from __future__ import annotations

import pytest

from platform_shared.core.sentry_constants import URL_MAX_LENGTH, URL_SEGMENT_MAX_LENGTH
from platform_shared.core.url_text_scrubbing import (
    is_token_like,
    scrub_path,
    scrub_url,
    url_scrubber_for_one_call,
)

_TOKEN = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_HEX = "3f2a9b7c1d4e5f60718293a4b5c6d7e8"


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
        ("https://user:p@ss@x.example.com/p", "https://x.example.com/p"),
        ("https://user:pa#ss@x.example.com/p", "https://x.example.com/p"),
        ("https://user:pa/ss@x.example.com/p?a=1", "https://x.example.com/p?a=[Filtered]"),
        ("https://user:pa?ss@x.example.com/p", "https://x.example.com/p"),
        ("https://u:p@ss/w0rd@x.example.com/p", "https://x.example.com/p"),
        ("https://u:a@b#c@x.example.com/p", "https://b"),
        ("https://u:123/abc@x.example.com/p", "https://u:123/{redacted}/p"),
        ("https://u:p@ss/w@Ab12Cd34Ef56Gh78Ij90.evil/p", "https://[Filtered]/p"),
        ("http://[broken/p?e=a@b.c&token=T1", "http://[Filtered]"),
        ("http://localhost:8000/reset?email=jane.doe@example.com&token=Ab12Cd34Ef56Gh78Ij90", "http://localhost:8000/reset?email=[Filtered]&token=[Filtered]"),
        ("https://u:p@h/a?e=x@y.com&token=Ab12Cd34Ef56Gh78Ij90", "https://h/a?e=[Filtered]&token=[Filtered]"),
        ("https://h:8443/p#x@b&tok=Ab12Cd34Ef56Gh78Ij90", "https://h:8443/p"),
        ("https://h:8443/a?x=y@Ab12Cd34Ef56Gh78Ij90.evil", "https://h:8443/a?x=[Filtered]"),
        ("https://h:8443/p?e=jane@gmail.com", "https://h:8443/p?e=[Filtered]"),
        ("https://h/verify?dGhpcyBpcyBhIHNlY3JldA==", "https://h/verify?{redacted}=[Filtered]"),
        ("https://h/p?dGhpcyBpcyBhIHNlY3JldA==&a=1", "https://h/p?{redacted}=[Filtered]&a=[Filtered]"),
        ("https://h/p?jane.doe@gmail.com=1", "https://h/p?{redacted}=[Filtered]"),
        ("https://h/p?token[Ab12Cd34Ef56Gh78Ij90]=1", "https://h/p?token[{redacted}]=[Filtered]"),
        ("https://h/p?with_counts=1&page[size]=2&utm_source=x", "https://h/p?with_counts=[Filtered]&page[size]=[Filtered]&utm_source=[Filtered]"),
        ("https://u:12?q@h.example/p/Ab12Cd34Ef56Gh78Ij90", "https://u:12?[Filtered]"),
        ("https://svc:pa@Ab12Cd34Ef56Gh78Ij90#x@api.example.com/v1", "https://[Filtered]"),
        ("https://svc:pa@secretword1234567890?x@api.example.com/v1", "https://[Filtered]?[Filtered]"),
        ("https://svc:pw@my_host.internal/p", "https://my_host.internal/p"),
        ("https://admin:2024#Spring@db.internal/p", "https://admin:2024"),
        ("https://admin:2024/x@h/p", "https://admin:2024/{redacted}/p"),
        ("https://h:8443/feed/jane@gmail.com/x", "https://h:8443/feed/{redacted}/x"),
        ("https://api.example.com:8443/v1/users/@me", "https://api.example.com:8443/v1/users/@me"),
        ("http://localhost:8000/api/users/@me", "http://localhost:8000/api/users/@me"),
        ("http://[::1]/users/@me", "http://[::1]/users/@me"),
        ("https://discord.com/api/v10/users/@me/channels", "https://discord.com/api/v10/users/@me/channels"),
        ("webcal://p1.icloud.com/published/2/MTIzNDU2Nzg5MDEyMzQ1Nk1UTXpOakl4TlRNNA", "webcal://p1.icloud.com/published/2/{redacted}"),
        ("HTTPS://x.example.com/ical/Zk3mQ9vTn2LpX7wRb4HsYa8D.ics", "https://x.example.com/ical/{redacted}.ics"),
        ("https://x.example.com/{redacted}.ics?a=[Filtered]", "https://x.example.com/{redacted}.ics?a=[Filtered]"),
    ],
)
def test_a_url_keeps_its_host_and_literal_path_and_loses_the_rest(url: str, expected: str) -> None:
    assert scrub_url(url) == expected


@pytest.mark.parametrize(
    "url",
    [
        f"https://calendar.google.com/calendar/ical/jane%40gmail.com/private-{_HEX}/basic.ics",
        f"https://calendar.google.com/calendar/ical/jane.doe%40example.com/private-{_HEX}/basic.ics",
        f"https://calendar.google.com/calendar/ical/jane@gmail.com/private-{_HEX}/basic.ics",
        f"https://outlook.office365.com/owa/calendar/0d6f2c1e6c0b4f559a522a3c1f0f7b11@example.com/{_HEX}123/calendar.ics",
    ],
)
def test_a_mailbox_in_a_path_is_replaced_whole_whatever_its_spelling(url: str) -> None:
    scrubbed = scrub_url(url)
    assert "jane" not in scrubbed
    assert "example.com" not in scrubbed.partition("/calendar/")[2]
    assert _HEX not in scrubbed
    assert scrubbed.endswith(("/basic.ics", "/calendar.ics"))
    assert "/{redacted}/" in scrubbed


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        (f"[https://h/feed/{_TOKEN}]", "[https://h/feed/{redacted}]"),
        (f"<https://h/feed/{_TOKEN}|Open>", "<https://h/feed/{redacted}|Open>"),
        (f"https://h/feed/{_TOKEN};next", "https://h/feed/{redacted};next"),
        (f"https://h/feed/{_TOKEN}}}", "https://h/feed/{redacted}}"),
        (f"https://h/feed/{_TOKEN}*", "https://h/feed/{redacted}*"),
        (f"https://h/feed/k={_TOKEN}", "https://h/feed/k={redacted}"),
        ("https://h/t/Zk3mQ9vTn2+LpX7wRb4H==", "https://h/t/{redacted}"),
        (f"https://h/t;jsessionid={_TOKEN}", "https://h/t;jsessionid={redacted}"),
        ("https://h/t/Zk3mQ9vTn2+LpX7wRb4HsYa8D/9Qw", "https://h/t/{redacted}/9Qw"),
        (f"https://h/t/a:{_TOKEN}", "https://h/t/a:{redacted}"),
    ],
)
def test_a_token_next_to_any_other_character_is_still_replaced(text: str, expected: str) -> None:
    assert url_scrubber_for_one_call()(text) == expected


def test_a_url_that_cannot_be_parsed_keeps_nothing() -> None:
    assert scrub_url("https://[broken/path?token=abc") == "https://[Filtered]"


def test_a_jwt_in_a_path_is_replaced_piece_by_piece() -> None:
    assert scrub_path("/cb/aaaaaaaaaaaaaaaa1.bbbbbbbbbbbbbbbb2.cccccccccccccccc3") == "/cb/{redacted}.{redacted}.{redacted}"


@pytest.mark.parametrize("word", ["icalendar", "organizations", "v1beta1", "2024-05-12", "report", "{token}", "ics", ""])
def test_ordinary_segments_are_not_token_like(word: str) -> None:
    assert not is_token_like(word)


def test_urls_inside_text_are_reduced_and_the_text_around_them_is_kept() -> None:
    text = "Client error '404' for url 'https://h.example.com/ical/Zk3mQ9vTn2LpX7wRb4HsYa8D.ics?q=nurse#f'. Retry (https://h.example.com/a?b=1)."
    assert url_scrubber_for_one_call()(text) == (
        "Client error '404' for url 'https://h.example.com/ical/{redacted}.ics?q=[Filtered]'. Retry (https://h.example.com/a?b=[Filtered])."
    )


def test_text_without_a_url_is_returned_as_it_is() -> None:
    assert url_scrubber_for_one_call()("no link here, only /ical/Zk3mQ9vTn2LpX7wRb4HsYa8D") == "no link here, only /ical/Zk3mQ9vTn2LpX7wRb4HsYa8D"


@pytest.mark.parametrize(
    "url",
    [
        f"https://calendar.google.com/calendar/ical/jane%2540gmail.com/private-{_HEX}/basic.ics",
        f"https://calendar.google.com/calendar/ical/jane%252540gmail.com/private-{_HEX}/basic.ics",
        "https://h.example.com/p?jane%2540gmail.com=1",
    ],
)
def test_a_mailbox_percent_encoded_more_than_once_is_still_a_mailbox(url: str) -> None:
    assert "jane" not in scrub_url(url)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        (f'<img src="//cdn.example.com/feeds/{_TOKEN}.png?s=1#f">', '<img src="//cdn.example.com/feeds/{redacted}.png?s=[Filtered]">'),
        (f"feed //www.vrbo.com/icalendar/{_TOKEN}.ics failed", "feed //www.vrbo.com/icalendar/{redacted}.ics failed"),
        (f"(//localhost:8000/reset?token={_TOKEN})", "(//localhost:8000/reset?token=[Filtered])"),
        ("//user:hunter2@cdn.example.com/a", "//cdn.example.com/a"),
        ("//cdn.example.com", "//cdn.example.com"),
        ("//cdn.example.com.", "//cdn.example.com."),
        (f"//CDN.Example.COM/a?token={_TOKEN}", "//CDN.Example.COM/a?token=[Filtered]"),
        (f"///cdn.example.com/a?token={_TOKEN}", "///cdn.example.com/a?token=[Filtered]"),
        (
            f"see https://a.example.com/x?next=//cdn.example.com/a?token={_TOKEN} and //cdn.example.com/b?token={_TOKEN}",
            "see https://a.example.com/x?next=[Filtered] and //cdn.example.com/b?token=[Filtered]",
        ),
        ("//cdn.example.com/{redacted}.png?s=[Filtered]", "//cdn.example.com/{redacted}.png?s=[Filtered]"),
    ],
)
def test_a_scheme_relative_url_is_reduced_as_a_full_one_is(text: str, expected: str) -> None:
    assert url_scrubber_for_one_call()(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        r"re.compile(r'//[^\n]*|/\*.*?\*/')",
        "//button[@aria-label='Zk3mQ9vTn2LpX7wRb4HsYa8D']",
        "///4AAAAAAAAAAAAB//+///4AAAAAAAAAAAAD//////8AAAAAAAAAAAAH",
        "total = pages//Zk3mQ9vTn2LpX7wRb4HsYa8D",
        "// a comment, not a link",
        "//div[contains(., 'Apply')]",
        "WHERE url ~ '^(https?:)?//[a-z0-9.-]+\\.ics$'",
        "//*[@id='main']/div.x",
    ],
)
def test_a_double_slash_with_no_hostname_after_it_is_not_a_url(text: str) -> None:
    assert url_scrubber_for_one_call()(text) == text


def test_a_segment_still_decoding_after_the_rounds_allowed_is_replaced() -> None:
    nested = "%" + "25" * 50 + "40x"
    assert scrub_url(f"https://h.example.com/a/{nested}/b") == "https://h.example.com/a/{redacted}/b"


def test_a_segment_too_long_to_judge_is_replaced_unread() -> None:
    word = "a" * (URL_SEGMENT_MAX_LENGTH + 1)
    assert scrub_url(f"https://h.example.com/a/{word}/b?{word}=1") == "https://h.example.com/a/{redacted}/b?{redacted}=[Filtered]"


@pytest.mark.parametrize("prefix", ["https://h.example.com/", "//h.example.com/"])
def test_a_url_too_long_to_judge_keeps_only_its_scheme_and_host(prefix: str) -> None:
    url = prefix + "ab/" * (URL_MAX_LENGTH // 3)
    assert url_scrubber_for_one_call()(f"x {url} y") == f"x {prefix}[Filtered] y"


def test_a_url_too_long_to_judge_with_credentials_keeps_no_host() -> None:
    url = "https://u:hunter2@h.example.com/" + "ab/" * (URL_MAX_LENGTH // 3)
    assert url_scrubber_for_one_call()(url) == "https://[Filtered]"

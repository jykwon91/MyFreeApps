"""Which pasted links count as a LinkedIn profile, and what gets stored."""
from __future__ import annotations

import pytest

from app.core.linkedin_profile import parse_linkedin_profile


@pytest.mark.parametrize(
    ("pasted", "slug"),
    [
        ("https://www.linkedin.com/in/ada-lovelace/", "ada-lovelace"),
        ("linkedin.com/in/Ada-Lovelace", "ada-lovelace"),
        ("  http://linkedin.com/in/ada_l  ", "ada_l"),
        ("https://uk.linkedin.com/in/ada-lovelace/en", "ada-lovelace"),
        ("https://www.linkedin.com/in/ada-lovelace?utm_source=share#about", "ada-lovelace"),
        ("HTTPS://WWW.LINKEDIN.COM/IN/ADA", "ada"),
    ],
)
def test_profile_links_are_normalised(pasted: str, slug: str) -> None:
    profile = parse_linkedin_profile(pasted)
    assert profile is not None
    assert profile.slug == slug
    assert profile.url == f"https://www.linkedin.com/in/{slug}/"


def test_encoded_and_plain_non_ascii_slugs_are_the_same_profile() -> None:
    encoded = parse_linkedin_profile("linkedin.com/in/jos%C3%A9")
    plain = parse_linkedin_profile("linkedin.com/in/José")
    assert encoded == plain
    assert encoded is not None
    assert encoded.slug == "josé"
    assert encoded.url == "https://www.linkedin.com/in/jos%C3%A9/"


@pytest.mark.parametrize(
    "pasted",
    [
        "",
        "ada-lovelace",
        "https://www.linkedin.com/company/acme/",
        "https://www.linkedin.com/in/",
        "https://www.linkedin.com/in/ada/details/experience",
        "https://linkedin.com.evil.example/in/ada",
        "https://evil.example/in/ada",
        "https://user@linkedin.com/in/ada",
        "https://linkedin.com:8443/in/ada",
        "ftp://linkedin.com/in/ada",
        "javascript:alert(1)",
        "linkedin.com/in/a%2Fb",
        "linkedin.com/in/%ff",
        "linkedin.com/in/" + "a" * 101,
    ],
)
def test_other_links_are_refused(pasted: str) -> None:
    assert parse_linkedin_profile(pasted) is None

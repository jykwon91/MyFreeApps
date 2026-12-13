"""Parse and normalise LinkedIn member profile URLs.

Text handling only: the app never requests anything from linkedin.com.
"""
from __future__ import annotations

import re
import unicodedata
from typing import NamedTuple
from urllib.parse import quote, unquote, urlsplit

LINKEDIN_SLUG_MAX_LEN = 100

_HOST = re.compile(r"(?:(?:www|[a-z]{2})\.)?linkedin\.com")
_LOCALE_SEGMENT = re.compile(r"[A-Za-z]{2}")


class LinkedInProfile(NamedTuple):
    slug: str
    url: str


def parse_linkedin_profile(value: str) -> LinkedInProfile | None:
    """Return the slug and canonical URL of a ``linkedin.com/in/<slug>`` link.

    Accepts what people paste: with or without a scheme, ``www.`` or a country
    subdomain, a query string, a trailing slash or language code. Returns
    ``None`` for anything else (company pages, searches, other sites).
    """
    text = value.strip()
    if "://" not in text:
        text = f"https://{text}"
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or parts.username or port is not None:
        return None
    if not _HOST.fullmatch(parts.hostname or ""):
        return None

    segments = [segment for segment in parts.path.split("/") if segment]
    if len(segments) == 3 and _LOCALE_SEGMENT.fullmatch(segments[2]):
        segments = segments[:2]
    if len(segments) != 2 or segments[0].lower() != "in":
        return None

    try:
        slug = unicodedata.normalize("NFC", unquote(segments[1], errors="strict")).lower()
    except UnicodeDecodeError:
        return None
    if len(slug) > LINKEDIN_SLUG_MAX_LEN or not all(_is_slug_char(c) for c in slug):
        return None
    return LinkedInProfile(slug, f"https://www.linkedin.com/in/{quote(slug, safe='-_')}/")


def _is_slug_char(char: str) -> bool:
    # Letters, marks and numbers of any script, plus "-" and "_".
    return char in "-_" or unicodedata.category(char)[0] in "LMN"

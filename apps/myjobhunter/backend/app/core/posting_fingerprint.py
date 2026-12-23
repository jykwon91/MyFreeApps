"""The fingerprint two listings of one job posting share: ``discovered_jobs.content_hash``.

JSearch returns one posting once per publisher (LinkedIn, the company site,
ZipRecruiter...) under a different id each time, and a repost gets a new id
too. The fingerprint is what those copies agree on:

- the company, by ``company_key`` ("Nelnet, Inc." = "nelnet");
- the title, lowercased with punctuation and work-mode tags ("(Remote)")
  dropped and "Sr" read as "Senior". Seniority itself is kept;
- a location bucket: ``remote`` (plus the country when a non-US one is named),
  or, for any other posting, the city-level location with state names written
  as codes and the US left out. Two cities never share a bucket, so a company
  hiring one title in several offices keeps one posting per office.

The description is left out: publishers trim, reformat and append to it.
"""
from __future__ import annotations

import hashlib
import re
import unicodedata

from app.core.company_key import company_key
from app.core.discovery_placeholders import PLACEHOLDER_COMPANY, PLACEHOLDER_TITLE
from app.core.posting_fingerprint_constants import (
    FINGERPRINT_VERSION,
    REMOTE_COUNTRY_NAMES,
    REMOTE_TITLE_WORDS,
    TITLE_ABBREVIATIONS,
    US_COUNTRY_NAMES,
    US_REGION_NAMES,
    US_STATE_CODES,
    WORK_MODE_WORDS,
)

_JOINING_PUNCTUATION = re.compile(r"[.'’]")
# Kept inside a word so "C++" and "C#" stay distinct from "C".
_WORD = re.compile(r"[^\W_][\w+#]*")
_ON_SITE = re.compile(r"\bon[\s-]+site\b")
_WORK_FROM_HOME = re.compile(r"\bwork[\s-]+from[\s-]+home\b")
_LOCATION_SEPARATORS = re.compile(r"[,;|/()]|\s[-–—]\s")
_REMOTE = "remote"


def _any_word_of(names: frozenset[str] | dict[str, str]) -> re.Pattern[str]:
    return re.compile(r"\b(" + "|".join(sorted(map(re.escape, names), key=len, reverse=True)) + r")\b")


_REMOTE_COUNTRY = _any_word_of(REMOTE_COUNTRY_NAMES)
_US_REGION = _any_word_of(US_REGION_NAMES)


def posting_fingerprint(
    company_name: str | None,
    title: str | None,
    location: str | None,
    remote_type: str | None,
) -> str | None:
    """The hex SHA-256 of the posting's company, title and location bucket.

    ``None`` when the company or the title is blank, a placeholder, or has no
    letters or digits: blanks would all hash alike and merge unrelated postings.
    """
    company = _company_part(company_name)
    title_words = _title_words(title)
    if not company or not title_words:
        return None
    title_is_remote = not REMOTE_TITLE_WORDS.isdisjoint(title_words)
    kept_title = " ".join(
        TITLE_ABBREVIATIONS.get(word, word) for word in title_words if word not in WORK_MODE_WORDS
    )
    if not kept_title:
        return None
    bucket = _location_bucket(location, is_remote=remote_type == _REMOTE or title_is_remote)
    text = "\x1f".join((FINGERPRINT_VERSION, company, kept_title, bucket))
    return hashlib.sha256(text.encode()).hexdigest()


def _company_part(company_name: str | None) -> str:
    if not company_name or company_name.strip() == PLACEHOLDER_COMPANY:
        return ""
    return company_key(company_name)


def _title_words(title: str | None) -> list[str]:
    if not title or title.strip() == PLACEHOLDER_TITLE:
        return []
    text = _normalized(title)
    text = _WORK_FROM_HOME.sub("wfh", _ON_SITE.sub("onsite", text))
    return _WORD.findall(text)


def _location_bucket(location: str | None, *, is_remote: bool) -> str:
    parts = _location_parts(location)
    text = " ".join(parts)
    if is_remote or _REMOTE in text.split():
        found = _REMOTE_COUNTRY.findall(_US_REGION.sub(" ", text))
        countries = sorted({REMOTE_COUNTRY_NAMES[name] for name in found})
        return ":".join((_REMOTE, *countries))
    kept = [US_STATE_CODES.get(part, part) for part in parts if part not in US_COUNTRY_NAMES]
    words = [word for part in kept for word in part.split() if word not in WORK_MODE_WORDS]
    return "site:" + " ".join(words)


def _location_parts(location: str | None) -> list[str]:
    """The location's comma-separated parts as words, without postal codes."""
    if not location:
        return []
    text = _ON_SITE.sub("onsite", _normalized(location))
    parts = []
    for segment in _LOCATION_SEPARATORS.split(text):
        words = [word for word in _WORD.findall(segment) if not word.isdigit()]
        if words:
            parts.append(" ".join(words))
    return parts


def _normalized(text: str) -> str:
    return _JOINING_PUNCTUATION.sub("", unicodedata.normalize("NFKC", text).lower())

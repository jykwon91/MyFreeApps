"""The coarse key two listings of one job posting share: ``discovered_jobs.fingerprint``.

JSearch returns one posting once per publisher (LinkedIn, the company site,
ZipRecruiter...) under a different id each time, and a repost gets a new id
too. The fingerprint is what those copies agree on:

- the company, by ``company_key`` ("Nelnet, Inc." = "nelnet");
- the title, lowercased with punctuation and work-mode tags ("(Remote)")
  dropped, "Sr" read as "Senior" and "II" as "2". Seniority itself is kept;
- a location bucket: ``remote`` (plus the countries when one other than the US
  is named), or, for any other posting, the city-level location with state
  names written as codes and the US left out. Two cities never share a bucket.

It is a blocking key, not proof: a staffing agency or a big employer can list
several requisitions under one company, title and bucket. Which listings are
really one posting is decided by also comparing descriptions
(``posting_twin_policy``), and each such posting gets its own ``content_hash``
(``cluster_hash``).

Frozen at ``FINGERPRINT_VERSION``: the backfill migration carries its own copy
and ``tests/test_posting_fingerprint_golden.py`` pins the digests.
"""
from __future__ import annotations

import hashlib
import re
import unicodedata
import uuid

from app.core.company_key import company_key
from app.core.country_names import COUNTRY_CODES
from app.core.discovery_placeholders import PLACEHOLDER_COMPANY, PLACEHOLDER_TITLE
from app.core.posting_fingerprint_constants import (
    CA_COUNTRY_CODE,
    CA_PROVINCE_CODES,
    CA_PROVINCE_NAMES,
    COMPANY_SUFFIXES,
    FINGERPRINT_VERSION,
    REMOTE_FIELD_PHRASES,
    REMOTE_REGION_NAMES,
    REMOTE_TITLE_WORDS,
    TITLE_ABBREVIATIONS,
    US_COUNTRY_CODE,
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
_PLACE_CODES: dict[str, str] = {
    **COUNTRY_CODES, **REMOTE_REGION_NAMES, **dict.fromkeys(US_COUNTRY_NAMES, US_COUNTRY_CODE),
    **dict.fromkeys(CA_PROVINCE_NAMES, CA_COUNTRY_CODE),
}
_STATE_PARTS = frozenset({*US_STATE_CODES, *US_STATE_CODES.values()})


def _any_word_of(names: frozenset[str] | dict[str, str]) -> re.Pattern[str]:
    return re.compile(r"\b(" + "|".join(sorted(map(re.escape, names), key=len, reverse=True)) + r")\b")


_PLACE = _any_word_of(_PLACE_CODES)
_US_REGION = _any_word_of(US_REGION_NAMES)
_REMOTE_FIELD = _any_word_of(REMOTE_FIELD_PHRASES)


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


def cluster_hash(fingerprint: str, first_row_id: uuid.UUID) -> str:
    """The ``content_hash`` of a posting whose fingerprint another posting already holds.

    The first posting of a fingerprint uses the fingerprint itself; each further
    distinct one is keyed by its first row, so the hash never changes after.
    """
    return hashlib.sha256(f"{fingerprint}:{first_row_id}".encode()).hexdigest()


def _company_part(company_name: str | None) -> str:
    """``company_key``, less the longer legal suffixes it keeps ("Cerner Corporation" is Cerner)."""
    if not company_name or company_name.strip() == PLACEHOLDER_COMPANY:
        return ""
    words = company_key(company_name).split()
    while len(words) > 1 and words[-1] in COMPANY_SUFFIXES:
        words = words[:-1]
    return " ".join(words)


def _title_words(title: str | None) -> list[str]:
    if not title or title.strip() == PLACEHOLDER_TITLE:
        return []
    text = _normalized(title)
    text = _REMOTE_FIELD.sub(lambda match: REMOTE_FIELD_PHRASES[match.group(1)], text)
    text = _WORK_FROM_HOME.sub("wfh", _ON_SITE.sub("onsite", text))
    return _WORD.findall(text)


def _location_bucket(location: str | None, *, is_remote: bool) -> str:
    parts = _location_parts(location)
    text = " ".join(parts)
    if is_remote or _REMOTE in text.split():
        return ":".join((_REMOTE, *_remote_scope(parts, text)))
    kept = [US_STATE_CODES.get(part, part) for part in parts if part not in US_COUNTRY_NAMES]
    words = [word for part in kept for word in part.split() if word not in WORK_MODE_WORDS]
    return "site:" + " ".join(words)


def _remote_scope(parts: list[str], text: str) -> list[str]:
    """The countries a remote posting is limited to; none for the US alone or anywhere.

    A US office ("Lebanon, PA") means a US posting, whatever its city is called.
    The US is named only next to another country: "US or Canada" is not "Canada".
    """
    if not _STATE_PARTS.isdisjoint(parts):
        return []
    codes = {_PLACE_CODES[name] for name in _PLACE.findall(_US_REGION.sub(" ", text))}
    if not CA_PROVINCE_CODES.isdisjoint(parts):
        codes.add(CA_COUNTRY_CODE)
    if codes == {US_COUNTRY_CODE}:
        return []
    return sorted(codes)


def _location_parts(location: str | None) -> list[str]:
    """The location's comma-separated parts as words, without accents or postal codes."""
    if not location:
        return []
    folded = "".join(
        char for char in unicodedata.normalize("NFKD", location) if not unicodedata.combining(char)
    )
    text = _ON_SITE.sub("onsite", _normalized(folded))
    parts = []
    for segment in _LOCATION_SEPARATORS.split(text):
        words = [word for word in _WORD.findall(segment) if not word.isdigit()]
        if words:
            parts.append(" ".join(words))
    return parts


def _normalized(text: str) -> str:
    return _JOINING_PUNCTUATION.sub("", unicodedata.normalize("NFKC", text).lower())

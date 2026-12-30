"""Word tables for ``posting_fingerprint``.

Changing any table (or ``country_names`` / ``company_key``) changes the hashes of
postings already stored. ``tests/test_posting_fingerprint_golden.py`` pins them:
a change there needs a ``FINGERPRINT_VERSION`` bump and a migration that
rehashes ``discovered_jobs``.
"""
from __future__ import annotations

# Part of the hashed text, so a rule change can never collide with an old hash.
FINGERPRINT_VERSION = "v1"

# Trailing legal words dropped from the company on top of ``company_key``'s own
# (inc, llc, ltd, corp, co, gmbh). Here, not in ``company_key``: LinkedIn
# connection matching owns that one, and the fingerprint must not move with it.
COMPANY_SUFFIXES = frozenset({
    "inc", "llc", "ltd", "corp", "co", "gmbh", "corporation", "company", "limited", "plc", "llp",
})

# Work-mode words dropped from a title ("Senior Engineer (Remote)"). The mode
# is a property of the location bucket, not of the role's name.
WORK_MODE_WORDS = frozenset({"remote", "hybrid", "onsite", "wfh"})
REMOTE_TITLE_WORDS = frozenset({"remote", "wfh"})
# Titles where "remote" names the field, not the work mode.
REMOTE_FIELD_PHRASES: dict[str, str] = {
    "remote sensing": "remotesensing",
    "remote pilot": "remotepilot",
}

# Spellings of one word that boards disagree on. Seniority is kept: "Senior"
# and "Staff" are different roles, so only the abbreviations are unified, and
# level numerals are read one way ("Engineer II" = "Engineer 2"). A title with
# no level stays distinct from level 1 ("Engineer" vs "Engineer I").
TITLE_ABBREVIATIONS: dict[str, str] = {
    "sr": "senior",
    "snr": "senior",
    "jr": "junior",
    "mgr": "manager",
    "i": "1",
    "ii": "2",
    "iii": "3",
    "iv": "4",
    "v": "5",
}

# Dropped from a location: the app's users search the US, and boards write it
# in a dozen ways ("Austin, TX", "Austin, Texas, United States").
US_COUNTRY_NAMES = frozenset({
    "us", "usa", "u s", "u s a", "united states", "united states of america", "america",
})
US_COUNTRY_CODE = "us"

US_STATE_CODES: dict[str, str] = {
    "alabama": "al", "alaska": "ak", "arizona": "az", "arkansas": "ar", "california": "ca",
    "colorado": "co", "connecticut": "ct", "delaware": "de", "district of columbia": "dc",
    "florida": "fl", "georgia": "ga", "hawaii": "hi", "idaho": "id", "illinois": "il",
    "indiana": "in", "iowa": "ia", "kansas": "ks", "kentucky": "ky", "louisiana": "la",
    "maine": "me", "maryland": "md", "massachusetts": "ma", "michigan": "mi", "minnesota": "mn",
    "mississippi": "ms", "missouri": "mo", "montana": "mt", "nebraska": "ne", "nevada": "nv",
    "new hampshire": "nh", "new jersey": "nj", "new mexico": "nm", "new york": "ny",
    "north carolina": "nc", "north dakota": "nd", "ohio": "oh", "oklahoma": "ok", "oregon": "or",
    "pennsylvania": "pa", "rhode island": "ri", "south carolina": "sc", "south dakota": "sd",
    "tennessee": "tn", "texas": "tx", "utah": "ut", "vermont": "vt", "virginia": "va",
    "washington": "wa", "west virginia": "wv", "wisconsin": "wi", "wyoming": "wy",
}

# US regions whose names contain a country's ("New Mexico", "New England"):
# read out of a location before looking for a country in it.
US_REGION_NAMES = frozenset({*US_STATE_CODES, "new england"})

# Multi-country regions a remote posting may be limited to, alongside the
# countries in ``country_names.COUNTRY_CODES``.
REMOTE_REGION_NAMES: dict[str, str] = {
    "europe": "eu", "eu": "eu", "european union": "eu", "emea": "emea", "apac": "apac",
    "latam": "latam", "latin america": "latam", "south america": "latam", "central america": "latam",
    "north america": "amer",
}
# Canada's provinces and territories: a remote posting naming one is limited to Canada.
# Codes count only as a whole location part ("Toronto, ON"), names anywhere.
CA_COUNTRY_CODE = "ca"
CA_PROVINCE_NAMES: frozenset[str] = frozenset({
    "alberta", "british columbia", "manitoba", "new brunswick", "newfoundland", "newfoundland and labrador",
    "nova scotia", "northwest territories", "nunavut", "ontario", "prince edward island", "quebec",
    "saskatchewan", "yukon",
})
CA_PROVINCE_CODES: frozenset[str] = frozenset({
    "ab", "bc", "mb", "nb", "nl", "ns", "nt", "nu", "on", "pe", "qc", "sk", "yt",
})

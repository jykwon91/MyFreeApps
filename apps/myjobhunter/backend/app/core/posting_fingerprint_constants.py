"""Word tables for ``posting_fingerprint``.

Changing any table changes the hashes of postings already stored, so it needs a
``FINGERPRINT_VERSION`` bump and a migration that rehashes ``discovered_jobs``.
"""
from __future__ import annotations

# Part of the hashed text, so a rule change can never collide with an old hash.
FINGERPRINT_VERSION = "v1"

# Work-mode words dropped from a title ("Senior Engineer (Remote)"). The mode
# is a property of the location bucket, not of the role's name.
WORK_MODE_WORDS = frozenset({"remote", "hybrid", "onsite", "wfh"})
REMOTE_TITLE_WORDS = frozenset({"remote", "wfh"})

# Spellings of one word that boards disagree on. Seniority is kept: "Senior"
# and "Staff" are different roles, so only the abbreviations are unified.
TITLE_ABBREVIATIONS: dict[str, str] = {
    "sr": "senior",
    "snr": "senior",
    "jr": "junior",
    "mgr": "manager",
}

# Dropped from a location: the app's users search the US, and boards write it
# in a dozen ways ("Austin, TX", "Austin, Texas, United States").
US_COUNTRY_NAMES = frozenset({
    "us", "usa", "u s", "u s a", "united states", "united states of america", "america",
})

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

# Countries a remote posting is commonly limited to. "Remote - Canada" and
# "Remote - US" are separate hires (employer of record, pay band), so a remote
# posting naming one of these is bucketed by it; one naming none is US/anywhere.
REMOTE_COUNTRY_NAMES: dict[str, str] = {
    "canada": "ca", "mexico": "mx", "brazil": "br", "argentina": "ar", "colombia": "co",
    "united kingdom": "gb", "uk": "gb", "england": "gb", "scotland": "gb", "ireland": "ie",
    "germany": "de", "france": "fr", "spain": "es", "portugal": "pt", "netherlands": "nl",
    "belgium": "be", "poland": "pl", "romania": "ro", "ukraine": "ua", "sweden": "se",
    "switzerland": "ch", "italy": "it", "india": "in", "philippines": "ph", "singapore": "sg",
    "japan": "jp", "australia": "au", "new zealand": "nz", "israel": "il", "europe": "eu",
    "emea": "emea", "latam": "latam", "apac": "apac",
}

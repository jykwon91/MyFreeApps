"""Fingerprint stored discovered jobs and retire the duplicate copies

Revision ID: postfp261222
Revises: salcur261221
Create Date: 2026-12-22

``discovered_jobs.content_hash`` was never written, so the same posting listed
by several JSearch publishers (or reposted) was stored once per id: up to 7
copies of one posting on production. This adds ``fingerprint`` (company, title,
location bucket: the rows a listing may be a copy of) and, for stored rows:

1. gives every row its fingerprint;
2. within one user's rows of one fingerprint, groups the copies of one posting:
   a row is a copy of a posting when its description matches
   (``descriptions_match``) that of the posting's kept row or of a recent
   dismissal of it, as the app compares a fetched listing (``_postings``). A row whose
   description is missing or too short to compare is a posting of its own, so
   it is never expired on the coarse match alone. An agency's or a big
   employer's two requisitions of one title stay two postings;
3. gives each posting a ``content_hash`` (the fingerprint, or for a further
   posting of the same fingerprint ``sha256(fingerprint:<its best row's id>)``)
   and keeps one undismissed row of it, as ``uq_discovered_user_content_hash``
   requires:
   - the one kept: applied, else saved, else still listed, else from the
     company's own board, else scored, else the newest;
   - dismissed copies keep the hash (the index skips them);
   - when a copy was dismissed or applied to within the last 90 days and none
     is saved or applied, no copy is kept: the user turned the posting down;
   - a saved or applied copy that isn't kept stays as it is, with no hash;
   - every other copy is expired, with no hash. Nothing is deleted, and no other
     table has a foreign key to ``discovered_jobs``.

Frozen: everything this computes is copied below at fingerprint ``v1`` rather
than imported from ``app``, so a later change to the app's code can neither
break this revision nor change what it wrote. ``tests/test_posting_fingerprint_golden.py``
pins the digests and ``tests/test_posting_twin_policy.py`` checks this copy
agrees with ``app.core``.

Idempotent for a given moment: a second run makes the same groups and writes
nothing, except where the 90-day window has moved on in between.

``updated_at`` is left as it was: the 90-day window reads it as "last listed".

Downgrade drops ``fingerprint`` and clears ``content_hash``. The copies this
expired stay expired; they are the rows whose ``expired_at`` is this
migration's ``now()`` (one value for the whole run, logged below), and can be
brought back with ``UPDATE discovered_jobs SET expired_at = NULL WHERE
expired_at = '<logged time>'``. ``plan()`` is a pure function: run it over a
read-only ``SELECT`` of the table to see what an upgrade would do.
"""
import hashlib
import logging
import re
import unicodedata
from collections import defaultdict
from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "postfp261222"
down_revision: str | None = "salcur261221"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")

# ---------------------------------------------------------------------------
# Frozen v1 fingerprint (app.core.posting_fingerprint, app.core.company_key,
# app.core.posting_fingerprint_constants, app.core.country_names)
# ---------------------------------------------------------------------------

_FINGERPRINT_VERSION = "v1"
_PLACEHOLDER_TITLE = "Untitled role"
_PLACEHOLDER_COMPANY = "Unknown company"
_LEGAL_SUFFIXES = frozenset({"inc", "llc", "ltd", "corp", "co", "gmbh"})
_COMPANY_SUFFIXES = frozenset({
    'co', 'company', 'corp', 'corporation', 'gmbh', 'inc', 'limited', 'llc', 'llp', 'ltd', 'plc',
})
_WORK_MODE_WORDS = frozenset({"remote", "hybrid", "onsite", "wfh"})
_REMOTE_TITLE_WORDS = frozenset({"remote", "wfh"})
_REMOTE_FIELD_PHRASES = {
    'remote pilot': 'remotepilot', 'remote sensing': 'remotesensing',
}
_TITLE_ABBREVIATIONS = {
    'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'jr': 'junior', 'mgr': 'manager', 'snr': 'senior',
    'sr': 'senior', 'v': '5',
}
_US_COUNTRY_NAMES = frozenset({
    'america', 'u s', 'u s a', 'united states', 'united states of america', 'us', 'usa',
})
_US_COUNTRY_CODE = "us"
_US_STATE_CODES = {
    'alabama': 'al', 'alaska': 'ak', 'arizona': 'az', 'arkansas': 'ar', 'california': 'ca', 'colorado': 'co',
    'connecticut': 'ct', 'delaware': 'de', 'district of columbia': 'dc', 'florida': 'fl', 'georgia': 'ga',
    'hawaii': 'hi', 'idaho': 'id', 'illinois': 'il', 'indiana': 'in', 'iowa': 'ia', 'kansas': 'ks',
    'kentucky': 'ky', 'louisiana': 'la', 'maine': 'me', 'maryland': 'md', 'massachusetts': 'ma',
    'michigan': 'mi', 'minnesota': 'mn', 'mississippi': 'ms', 'missouri': 'mo', 'montana': 'mt',
    'nebraska': 'ne', 'nevada': 'nv', 'new hampshire': 'nh', 'new jersey': 'nj', 'new mexico': 'nm',
    'new york': 'ny', 'north carolina': 'nc', 'north dakota': 'nd', 'ohio': 'oh', 'oklahoma': 'ok',
    'oregon': 'or', 'pennsylvania': 'pa', 'rhode island': 'ri', 'south carolina': 'sc', 'south dakota': 'sd',
    'tennessee': 'tn', 'texas': 'tx', 'utah': 'ut', 'vermont': 'vt', 'virginia': 'va', 'washington': 'wa',
    'west virginia': 'wv', 'wisconsin': 'wi', 'wyoming': 'wy',
}
_US_REGION_NAMES = frozenset({*_US_STATE_CODES, "new england"})
_REMOTE_REGION_NAMES = {
    'apac': 'apac', 'central america': 'latam', 'emea': 'emea', 'eu': 'eu', 'europe': 'eu',
    'european union': 'eu', 'latam': 'latam', 'latin america': 'latam', 'north america': 'amer',
    'south america': 'latam',
}
_CA_COUNTRY_CODE = "ca"
_CA_PROVINCE_NAMES = frozenset({
    'alberta', 'british columbia', 'manitoba', 'new brunswick', 'newfoundland', 'newfoundland and labrador',
    'northwest territories', 'nova scotia', 'nunavut', 'ontario', 'prince edward island', 'quebec',
    'saskatchewan', 'yukon',
})
_CA_PROVINCE_CODES = frozenset({
    'ab', 'bc', 'mb', 'nb', 'nl', 'ns', 'nt', 'nu', 'on', 'pe', 'qc', 'sk', 'yt',
})
_COUNTRY_CODES = {
    'afghanistan': 'af', 'aland islands': 'ax', 'albania': 'al', 'algeria': 'dz', 'american samoa': 'as',
    'andorra': 'ad', 'angola': 'ao', 'anguilla': 'ai', 'antarctica': 'aq', 'antigua and barbuda': 'ag',
    'argentina': 'ar', 'armenia': 'am', 'aruba': 'aw', 'australia': 'au', 'austria': 'at',
    'azerbaijan': 'az', 'bahamas': 'bs', 'bahrain': 'bh', 'bangladesh': 'bd', 'barbados': 'bb',
    'belarus': 'by', 'belgium': 'be', 'belize': 'bz', 'benin': 'bj', 'bermuda': 'bm', 'bhutan': 'bt',
    'bolivia': 'bo', 'bosnia': 'ba', 'bosnia and herzegovina': 'ba', 'botswana': 'bw', 'bouvet island': 'bv',
    'brazil': 'br', 'british indian ocean territory': 'io', 'brunei': 'bn', 'brunei darussalam': 'bn',
    'bulgaria': 'bg', 'burkina faso': 'bf', 'burma': 'mm', 'burundi': 'bi', 'cabo verde': 'cv',
    'cambodia': 'kh', 'cameroon': 'cm', 'canada': 'ca', 'cape verde': 'cv', 'cayman islands': 'ky',
    'central african republic': 'cf', 'chad': 'td', 'chile': 'cl', 'china': 'cn', 'christmas island': 'cx',
    'colombia': 'co', 'comoros': 'km', 'congo': 'cg', 'cook islands': 'ck', 'costa rica': 'cr',
    'cote divoire': 'ci', 'croatia': 'hr', 'cuba': 'cu', 'curacao': 'cw', 'cyprus': 'cy',
    'czech republic': 'cz', 'czechia': 'cz', 'democratic republic of the congo': 'cd', 'denmark': 'dk',
    'djibouti': 'dj', 'dominica': 'dm', 'dominican republic': 'do', 'dr congo': 'cd', 'east timor': 'tl',
    'ecuador': 'ec', 'egypt': 'eg', 'el salvador': 'sv', 'england': 'gb', 'equatorial guinea': 'gq',
    'eritrea': 'er', 'estonia': 'ee', 'eswatini': 'sz', 'ethiopia': 'et', 'faroe islands': 'fo',
    'fiji': 'fj', 'finland': 'fi', 'france': 'fr', 'french guiana': 'gf', 'french polynesia': 'pf',
    'french southern territories': 'tf', 'gabon': 'ga', 'gambia': 'gm', 'georgia': 'ge', 'germany': 'de',
    'ghana': 'gh', 'gibraltar': 'gi', 'greece': 'gr', 'greenland': 'gl', 'grenada': 'gd', 'guadeloupe': 'gp',
    'guam': 'gu', 'guatemala': 'gt', 'guernsey': 'gg', 'guinea': 'gn', 'guinea-bissau': 'gw', 'guyana': 'gy',
    'haiti': 'ht', 'heard island and mcdonald islands': 'hm', 'holland': 'nl', 'honduras': 'hn',
    'hong kong': 'hk', 'hungary': 'hu', 'iceland': 'is', 'india': 'in', 'indonesia': 'id', 'iran': 'ir',
    'iraq': 'iq', 'ireland': 'ie', 'isle of man': 'im', 'israel': 'il', 'italy': 'it', 'ivory coast': 'ci',
    'jamaica': 'jm', 'japan': 'jp', 'jersey': 'je', 'jordan': 'jo', 'kazakhstan': 'kz', 'kenya': 'ke',
    'kiribati': 'ki', 'korea': 'kr', 'kuwait': 'kw', 'kyrgyzstan': 'kg',
    'lao peoples democratic republic': 'la', 'laos': 'la', 'latvia': 'lv', 'lebanon': 'lb', 'lesotho': 'ls',
    'liberia': 'lr', 'libya': 'ly', 'liechtenstein': 'li', 'lithuania': 'lt', 'luxembourg': 'lu',
    'macao': 'mo', 'macedonia': 'mk', 'madagascar': 'mg', 'malawi': 'mw', 'malaysia': 'my', 'maldives': 'mv',
    'mali': 'ml', 'malta': 'mt', 'marshall islands': 'mh', 'martinique': 'mq', 'mauritania': 'mr',
    'mauritius': 'mu', 'mayotte': 'yt', 'mexico': 'mx', 'micronesia': 'fm', 'moldova': 'md', 'monaco': 'mc',
    'mongolia': 'mn', 'montenegro': 'me', 'montserrat': 'ms', 'morocco': 'ma', 'mozambique': 'mz',
    'myanmar': 'mm', 'namibia': 'na', 'nauru': 'nr', 'nepal': 'np', 'netherlands': 'nl',
    'new caledonia': 'nc', 'new zealand': 'nz', 'nicaragua': 'ni', 'niger': 'ne', 'nigeria': 'ng',
    'niue': 'nu', 'norfolk island': 'nf', 'north korea': 'kp', 'north macedonia': 'mk',
    'northern ireland': 'gb', 'northern mariana islands': 'mp', 'norway': 'no', 'oman': 'om',
    'pakistan': 'pk', 'palau': 'pw', 'palestine': 'ps', 'panama': 'pa', 'papua new guinea': 'pg',
    'paraguay': 'py', 'peru': 'pe', 'philippines': 'ph', 'pitcairn': 'pn', 'poland': 'pl', 'portugal': 'pt',
    'puerto rico': 'pr', 'qatar': 'qa', 'reunion': 're', 'romania': 'ro', 'russia': 'ru',
    'russian federation': 'ru', 'rwanda': 'rw', 'saint barthelemy': 'bl', 'saint kitts and nevis': 'kn',
    'saint lucia': 'lc', 'saint pierre and miquelon': 'pm', 'saint vincent and the grenadines': 'vc',
    'samoa': 'ws', 'san marino': 'sm', 'sao tome and principe': 'st', 'saudi arabia': 'sa', 'scotland': 'gb',
    'senegal': 'sn', 'serbia': 'rs', 'seychelles': 'sc', 'sierra leone': 'sl', 'singapore': 'sg',
    'slovakia': 'sk', 'slovenia': 'si', 'solomon islands': 'sb', 'somalia': 'so', 'south africa': 'za',
    'south georgia and the south sandwich islands': 'gs', 'south korea': 'kr', 'south sudan': 'ss',
    'spain': 'es', 'sri lanka': 'lk', 'st kitts and nevis': 'kn', 'st lucia': 'lc', 'sudan': 'sd',
    'suriname': 'sr', 'svalbard and jan mayen': 'sj', 'swaziland': 'sz', 'sweden': 'se', 'switzerland': 'ch',
    'syria': 'sy', 'syrian arab republic': 'sy', 'taiwan': 'tw', 'tajikistan': 'tj', 'tanzania': 'tz',
    'thailand': 'th', 'the netherlands': 'nl', 'timor-leste': 'tl', 'togo': 'tg', 'tokelau': 'tk',
    'tonga': 'to', 'trinidad and tobago': 'tt', 'tunisia': 'tn', 'turkey': 'tr', 'turkiye': 'tr',
    'turkmenistan': 'tm', 'turks and caicos islands': 'tc', 'tuvalu': 'tv', 'uae': 'ae', 'uganda': 'ug',
    'uk': 'gb', 'ukraine': 'ua', 'united arab emirates': 'ae', 'united kingdom': 'gb', 'uruguay': 'uy',
    'uzbekistan': 'uz', 'vanuatu': 'vu', 'vatican': 'va', 'venezuela': 've', 'viet nam': 'vn',
    'vietnam': 'vn', 'wales': 'gb', 'wallis and futuna': 'wf', 'western sahara': 'eh', 'yemen': 'ye',
    'zambia': 'zm', 'zimbabwe': 'zw',
}

_COMPANY_JOINING_PUNCTUATION = re.compile(r"[.'’]")
_JOINING_PUNCTUATION = re.compile(r"[.'’]")
_WORD = re.compile(r"[^\W_][\w+#]*")
_ON_SITE = re.compile(r"\bon[\s-]+site\b")
_WORK_FROM_HOME = re.compile(r"\bwork[\s-]+from[\s-]+home\b")
_LOCATION_SEPARATORS = re.compile(r"[,;|/()]|\s[-–—]\s")
_REMOTE = "remote"
_PLACE_CODES = {
    **_COUNTRY_CODES, **_REMOTE_REGION_NAMES, **dict.fromkeys(_US_COUNTRY_NAMES, _US_COUNTRY_CODE),
    **dict.fromkeys(_CA_PROVINCE_NAMES, _CA_COUNTRY_CODE),
}
_STATE_PARTS = frozenset({*_US_STATE_CODES, *_US_STATE_CODES.values()})


def _any_word_of(names):
    return re.compile(r"\b(" + "|".join(sorted(map(re.escape, names), key=len, reverse=True)) + r")\b")


_PLACE = _any_word_of(_PLACE_CODES)
_US_REGION = _any_word_of(_US_REGION_NAMES)
_REMOTE_FIELD = _any_word_of(_REMOTE_FIELD_PHRASES)


def _company_key(name: str) -> str:
    text = _COMPANY_JOINING_PUNCTUATION.sub("", unicodedata.normalize("NFKC", name).lower())
    words = "".join(
        char if unicodedata.category(char)[0] in "LMN" else " " for char in text
    ).split()
    if len(words) > 1 and words[0] == "the":
        words = words[1:]
    while len(words) > 1 and words[-1] in _LEGAL_SUFFIXES:
        words = words[:-1]
    return " ".join(words)


def fingerprint(company_name, title, location, remote_type):
    company = _company_part(company_name)
    title_words = _title_words(title)
    if not company or not title_words:
        return None
    title_is_remote = not _REMOTE_TITLE_WORDS.isdisjoint(title_words)
    kept_title = " ".join(
        _TITLE_ABBREVIATIONS.get(word, word) for word in title_words if word not in _WORK_MODE_WORDS
    )
    if not kept_title:
        return None
    bucket = _location_bucket(location, is_remote=remote_type == _REMOTE or title_is_remote)
    text = "\x1f".join((_FINGERPRINT_VERSION, company, kept_title, bucket))
    return hashlib.sha256(text.encode()).hexdigest()


def _company_part(company_name):
    if not company_name or company_name.strip() == _PLACEHOLDER_COMPANY:
        return ""
    words = _company_key(company_name).split()
    while len(words) > 1 and words[-1] in _COMPANY_SUFFIXES:
        words = words[:-1]
    return " ".join(words)


def cluster_hash(fingerprint_value, first_row_id):
    return hashlib.sha256(f"{fingerprint_value}:{first_row_id}".encode()).hexdigest()


def _title_words(title):
    if not title or title.strip() == _PLACEHOLDER_TITLE:
        return []
    text = _normalized(title)
    text = _REMOTE_FIELD.sub(lambda match: _REMOTE_FIELD_PHRASES[match.group(1)], text)
    text = _WORK_FROM_HOME.sub("wfh", _ON_SITE.sub("onsite", text))
    return _WORD.findall(text)


def _location_bucket(location, *, is_remote):
    parts = _location_parts(location)
    text = " ".join(parts)
    if is_remote or _REMOTE in text.split():
        return ":".join((_REMOTE, *_remote_scope(parts, text)))
    kept = [_US_STATE_CODES.get(part, part) for part in parts if part not in _US_COUNTRY_NAMES]
    words = [word for part in kept for word in part.split() if word not in _WORK_MODE_WORDS]
    return "site:" + " ".join(words)


def _remote_scope(parts, text):
    if not _STATE_PARTS.isdisjoint(parts):
        return []
    codes = {_PLACE_CODES[name] for name in _PLACE.findall(_US_REGION.sub(" ", text))}
    if not _CA_PROVINCE_CODES.isdisjoint(parts):
        codes.add(_CA_COUNTRY_CODE)
    if codes == {_US_COUNTRY_CODE}:
        return []
    return sorted(codes)


def _location_parts(location):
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


def _normalized(text):
    return _JOINING_PUNCTUATION.sub("", unicodedata.normalize("NFKC", text).lower())


# ---------------------------------------------------------------------------
# Frozen v1 twin policy (app.core.description_similarity, app.core.posting_twin_policy)
# ---------------------------------------------------------------------------

_TURNED_DOWN_WINDOW = timedelta(days=90)
_DESCRIPTION_MATCH_THRESHOLD = 0.8
_DESCRIPTION_MIN_WORD_PAIRS = 50
_DESCRIPTION_MIN_LENGTH_RATIO = 0.5
_COMPANY_BOARD_SOURCES = frozenset({"greenhouse", "lever", "ashby"})
_DESCRIPTION_WORD = re.compile(r"[^\W_]+")


def descriptions_match(first, second):
    return pairs_match(word_pairs(first), word_pairs(second))


def pairs_match(first, second):
    shorter, longer = sorted((first, second), key=len)
    if len(shorter) < max(_DESCRIPTION_MIN_WORD_PAIRS, _DESCRIPTION_MIN_LENGTH_RATIO * len(longer)):
        return None
    return len(shorter & longer) / len(shorter) >= _DESCRIPTION_MATCH_THRESHOLD


def word_pairs(text):
    if not text:
        return frozenset()
    words = _DESCRIPTION_WORD.findall(unicodedata.normalize("NFKC", text).lower())
    return frozenset(zip(words, words[1:]))


def is_kept(row):
    return (
        row["saved_at"] is not None
        or row["saved_before_dismissed_at"] is not None
        or row["promoted_application_id"] is not None
    )


def is_listed(row, now):
    return row["expired_at"] is None and (row["source_expires_at"] is None or row["source_expires_at"] >= now)


def is_turned_down(row):
    return row["dismissed_at"] is not None or row["promoted_application_id"] is not None


def suppresses(row, now):
    if not is_turned_down(row):
        return False
    decided_at = row["dismissed_at"] or row["promoted_at"] or row["updated_at"]
    return max(decided_at, row["updated_at"]) >= now - _TURNED_DOWN_WINDOW


def keeper_rank(row, now):
    return (
        row["promoted_application_id"] is None,
        row["saved_at"] is None,
        not is_listed(row, now),
        row["source"] not in _COMPANY_BOARD_SOURCES,
        row["score"] is None,
        -row["discovered_at"].timestamp(),
        str(row["id"]),
    )


# ---------------------------------------------------------------------------
# The backfill
# ---------------------------------------------------------------------------

_ROWS = sa.text(
    """
    SELECT id, user_id, source, title, company_name, location, remote_type, description,
           fingerprint, content_hash, dismissed_at, saved_at, saved_before_dismissed_at,
           promoted_application_id, promoted_at, score, expired_at, source_expires_at,
           discovered_at, updated_at
    FROM discovered_jobs
    """
)
_CLEAR_HASH = sa.text("UPDATE discovered_jobs SET content_hash = NULL WHERE id = :id")
_WRITE = sa.text(
    """
    UPDATE discovered_jobs
    SET fingerprint = :fingerprint, content_hash = :content_hash,
        expired_at = COALESCE(expired_at, :expired_at)
    WHERE id = :id
    """
)


def plan(rows: Sequence[Mapping[str, Any]], now: datetime) -> dict[Any, tuple[str | None, str | None, bool]]:
    """Each row's id -> (fingerprint, content_hash, whether it is expired as a copy)."""
    groups: dict[tuple[Any, str], list[Mapping[str, Any]]] = defaultdict(list)
    target: dict[Any, tuple[str | None, str | None, bool]] = {}
    for row in rows:
        value = fingerprint(row["company_name"], row["title"], row["location"], row["remote_type"])
        target[row["id"]] = (value, None, False)
        if value is not None:
            groups[(row["user_id"], value)].append(row)

    for (_, value), group in groups.items():
        for index, posting in enumerate(_postings(group, now)):
            content_hash = value if index == 0 else cluster_hash(value, posting[0]["id"])
            for row_id, (hashed, expire) in _keep_one(posting, content_hash, now).items():
                target[row_id] = (value, hashed, expire)
    return target


def _postings(group, now, joined=None):
    """The rows of one fingerprint grouped into postings, as the app would have stored them.

    Each row joins the posting of the best-ranked hash-holding row its
    description matches, as ``posting_twin_policy.matching_posting`` places a
    fetched listing; otherwise it starts one. Hash-holding rows: dismissed ones
    turned down within the window, and a posting's keeper. So the keeper is
    known when a row is placed: the dismissals that turn a posting down go
    first, then the rest best-ranked first (kept rows rank first), and a
    posting's first undismissed row holds only if it will be kept. A copy never
    joins through a row that ends up expired. ``joined``, if given, gets each
    joining row's id -> the row it matched.
    """
    postings = []
    holders = []  # (rank, word pairs, posting index, row)
    turned_down = []
    ordered = sorted(group, key=lambda row: (
        not (row["dismissed_at"] is not None and suppresses(row, now)), keeper_rank(row, now),
    ))
    for row in ordered:
        pairs = word_pairs(row["description"])
        matched = [
            (rank, index, holder)
            for rank, holder_pairs, index, holder in holders if pairs_match(pairs, holder_pairs)
        ]
        if matched:
            _, index, holder = min(matched, key=lambda match: (match[0], match[1]))
            if joined is not None:
                joined[row["id"]] = holder
        else:
            index = len(postings)
            postings.append([])
            turned_down.append(False)
        posting = postings[index]
        if row["dismissed_at"] is not None:
            holds = suppresses(row, now)
        else:
            first = all(other["dismissed_at"] is not None for other in posting)
            holds = first and (is_kept(row) or not turned_down[index])
        turned_down[index] = turned_down[index] or suppresses(row, now)
        if holds:
            holders.append((keeper_rank(row, now), pairs, index, row))
        posting.append(row)
    return postings


def _keep_one(posting, content_hash, now):
    """Row id -> (its content_hash, whether it is expired) for the rows of one posting."""
    undismissed = [row for row in posting if row["dismissed_at"] is None]
    kept_by_user = any(is_kept(row) for row in undismissed)
    turned_down = any(suppresses(row, now) for row in posting)
    keeper = (
        min(undismissed, key=lambda row: keeper_rank(row, now))
        if undismissed and (kept_by_user or not turned_down) else None
    )
    decided = {}
    for row in posting:
        if row["dismissed_at"] is not None or row is keeper:
            decided[row["id"]] = (content_hash, False)
        else:
            decided[row["id"]] = (None, not is_kept(row))
    return decided


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        # Fail the deploy rather than queue behind a fetch and hold up the API behind this.
        op.execute("SET LOCAL lock_timeout = '5s'")
    # Holds ACCESS EXCLUSIVE on the table until commit: reads and fetch writes wait
    # for the backfill, so no fetch writes a copy the plan didn't see.
    # IF NOT EXISTS: a rerun (see the idempotency note) recomputes rather than fails.
    op.execute("ALTER TABLE discovered_jobs ADD COLUMN IF NOT EXISTS fingerprint VARCHAR(64)")
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_discovered_user_fingerprint ON discovered_jobs (user_id, fingerprint) "
        "WHERE fingerprint IS NOT NULL"
    )
    rows = bind.execute(_ROWS).mappings().all()
    now = bind.execute(sa.text("SELECT now()")).scalar_one()
    target = plan(rows, now)

    changes = []
    for row in rows:
        value, content_hash, copy = target[row["id"]]
        expire = copy and row["expired_at"] is None
        if value != row["fingerprint"] or content_hash != row["content_hash"] or expire:
            changes.append((row, value, content_hash, expire))
    # Free every hash that moves before any is written, so the unique index never sees two holders.
    moving = [
        {"id": row["id"]} for row, _, content_hash, _ in changes
        if row["content_hash"] is not None and content_hash != row["content_hash"]
    ]
    if moving:
        bind.execute(_CLEAR_HASH, moving)
    if changes:
        bind.execute(_WRITE, [
            {"id": row["id"], "fingerprint": value, "content_hash": content_hash,
             "expired_at": now if expire else None}
            for row, value, content_hash, expire in changes
        ])
    logger.info(
        "Fingerprinted %d discovered job(s); expired %d duplicate copies at %s",
        sum(1 for value, _, _ in target.values() if value is not None),
        sum(1 for *_, expire in changes if expire),
        now.isoformat(),
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_discovered_user_fingerprint")
    op.execute("ALTER TABLE discovered_jobs DROP COLUMN IF EXISTS fingerprint")
    op.execute("UPDATE discovered_jobs SET content_hash = NULL WHERE content_hash IS NOT NULL")

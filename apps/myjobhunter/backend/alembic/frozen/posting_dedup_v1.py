"""Frozen v1 of the posting fingerprint, description match and twin policy.

A copy, not an import, of ``app.core.posting_fingerprint`` (with its tables,
``app.core.company_key`` and ``app.core.country_names``),
``app.core.description_similarity`` and the predicates of
``app.core.posting_twin_policy``, as they were when the ``postfp261222``
backfill wrote ``fingerprint`` and ``content_hash``. The backfill loads this
file by path, so a later change to the app can neither break that revision nor
change what it computes.

Never edit: a change here would make a rerun of the backfill disagree with what
it stored. ``tests/test_posting_fingerprint_golden.py`` pins the digests and
every table; ``tests/test_posting_twin_policy.py`` checks it against the app.
"""
import hashlib
import re
import unicodedata
from datetime import timedelta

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

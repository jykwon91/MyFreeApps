"""Pinned fingerprint digests: stored ``fingerprint`` / ``content_hash`` values depend on them.

A change to ``posting_fingerprint`` (or ``company_key``, or a table either reads)
that moves any of these digests orphans every stored hash: rows stop matching
their own refetches and copies come back. Such a change needs a new fingerprint
version and a migration that rewrites the column, not a new digest here.

Both copies are pinned: the app's and the frozen one the backfill migration uses (``alembic/frozen/posting_dedup_v1.py``).
"""
from __future__ import annotations

import uuid
from datetime import timedelta

import pytest

from app.core import company_key
from app.core import posting_fingerprint_constants as tables
from app.core.country_names import COUNTRY_CODES
from app.core.discovery_placeholders import PLACEHOLDER_COMPANY, PLACEHOLDER_TITLE
from app.core.discovery_source_rank import COMPANY_BOARD_SOURCES
from app.core.posting_fingerprint import cluster_hash, posting_fingerprint
from app.core.posting_twin_constants import (
    DESCRIPTION_MATCH_THRESHOLD,
    DESCRIPTION_MIN_LENGTH_RATIO,
    DESCRIPTION_MIN_WORD_PAIRS,
    TURNED_DOWN_WINDOW_DAYS,
)
from tests.migration_module import load_frozen

_FROZEN = load_frozen("posting_dedup_v1")

GOLDEN: tuple[tuple[tuple[str, str, str, str], str], ...] = (
    (("Nelnet", "Remote Senior Software Engineer", "Lincoln, NE, US", "remote"),
     "f6b7b9540cce1c956b409c5847891cf50e4772314264eb3afcbe8d3206617f70"),
    (("Nelnet, Inc.", "Senior Software Engineer (Remote)", "Remote - US", "remote"),
     "f6b7b9540cce1c956b409c5847891cf50e4772314264eb3afcbe8d3206617f70"),
    (("Paycom", "Sr. Software Engineer", "Oklahoma City, OK, US", "onsite"),
     "37736b84ef1bfe279a363c79f5ca73838975bbb079a030b62f1f8e9c31fb9d59"),
    (("Garmin", "Software Engineer III", "Olathe, KS", "onsite"),
     "17f8007892faa1281abaf2664863c3bcaaaf08063560f61cbca1061453ce3347"),
    (("Dell Technologies", "Senior Software Engineer", "Round Rock, Texas", "hybrid"),
     "40ee24cae1d8e138f431c24aefb07111ed462aaefe96dbaf874ce827fe5eec2a"),
    (("Shopify", "Staff Engineer", "Remote - Canada", "remote"),
     "214d5091cc2c1056fc140000bd68100829545b3363e0a86aaa851ae3a066cdb9"),
    (("Shopify", "Staff Engineer", "Remote - US or Canada", "remote"),
     "aefaa3ddcd03e6e603732c2c3a0e33e880d7472943f40d949e62d73a3560280d"),
    (("Nubank", "Engenheiro de Software", "São Paulo, Brazil", "onsite"),
     "2356de19927fc74cffe4ba76ff55f7b94ebe295ab15667aaa8a2859c982a6eea"),
    (("Maxar", "Remote Sensing Engineer", "Westminster, CO", "onsite"),
     "2fa10051079f53c99d98e51bcc74188ba9e9d664a7be9fdca6b97141d23d7d4d"),
    (("The Home Depot", "Software Engineer 2", "Atlanta, GA", "unknown"),
     "d46f67d3e14b7552a102a21f117ad4675b2f0ec40d8fc25c5f9bff6184cde38c"),
    (("Cerner Corporation", "Senior Software Engineer", "Kansas City, MO", "onsite"),
     "7731e7d1cfe2ba40112aac8bdfc8128d7921f5e9778084093e151b008266c759"),
    (("Cerner", "Senior Software Engineer", "Kansas City, MO", "onsite"),
     "7731e7d1cfe2ba40112aac8bdfc8128d7921f5e9778084093e151b008266c759"),
    (("Jobot", "C# .NET Developer", "Remote", "remote"),
     "c6957b390af4e37678d19cef5ed77a8a782d308702ec4a599ccf8ff660270421"),
)
_ROW_ID = uuid.UUID("00000000-0000-4000-8000-000000000001")
_CLUSTER = "6e4a7888d27a5e0e6ffcaa6cad17f7ce32a1d22b130fa308482c729ac5c49cbc"


@pytest.mark.parametrize(("parts", "digest"), GOLDEN)
def test_the_app_fingerprint_is_pinned(parts: tuple[str, str, str, str], digest: str) -> None:
    assert posting_fingerprint(*parts) == digest


@pytest.mark.parametrize(("parts", "digest"), GOLDEN)
def test_the_migration_s_frozen_fingerprint_is_pinned(parts: tuple[str, str, str, str], digest: str) -> None:
    assert _FROZEN.fingerprint(*parts) == digest


def test_the_cluster_hash_is_pinned() -> None:
    assert cluster_hash(GOLDEN[0][1], _ROW_ID) == _FROZEN.cluster_hash(GOLDEN[0][1], _ROW_ID) == _CLUSTER


def test_the_frozen_tables_are_the_app_s_at_v1() -> None:
    """The digests above sample the tables; this compares every entry. Once the app's tables
    change, the fingerprint version must move on (and this test with it)."""
    assert tables.FINGERPRINT_VERSION == _FROZEN._FINGERPRINT_VERSION == "v1"
    assert _FROZEN._COUNTRY_CODES == COUNTRY_CODES
    assert _FROZEN._TITLE_ABBREVIATIONS == tables.TITLE_ABBREVIATIONS
    assert _FROZEN._REMOTE_FIELD_PHRASES == tables.REMOTE_FIELD_PHRASES
    assert _FROZEN._US_COUNTRY_NAMES == tables.US_COUNTRY_NAMES
    assert _FROZEN._US_STATE_CODES == tables.US_STATE_CODES
    assert _FROZEN._US_REGION_NAMES == tables.US_REGION_NAMES
    assert _FROZEN._REMOTE_REGION_NAMES == tables.REMOTE_REGION_NAMES
    assert _FROZEN._CA_PROVINCE_NAMES == tables.CA_PROVINCE_NAMES
    assert _FROZEN._CA_PROVINCE_CODES == tables.CA_PROVINCE_CODES
    assert _FROZEN._LEGAL_SUFFIXES == company_key._LEGAL_SUFFIXES
    assert _FROZEN._COMPANY_SUFFIXES == tables.COMPANY_SUFFIXES
    assert _FROZEN._WORK_MODE_WORDS == tables.WORK_MODE_WORDS
    assert _FROZEN._REMOTE_TITLE_WORDS == tables.REMOTE_TITLE_WORDS
    assert (_FROZEN._PLACEHOLDER_COMPANY, _FROZEN._PLACEHOLDER_TITLE) == (PLACEHOLDER_COMPANY, PLACEHOLDER_TITLE)
    assert _FROZEN._COMPANY_BOARD_SOURCES == COMPANY_BOARD_SOURCES
    assert (
        _FROZEN._DESCRIPTION_MATCH_THRESHOLD, _FROZEN._DESCRIPTION_MIN_WORD_PAIRS, _FROZEN._DESCRIPTION_MIN_LENGTH_RATIO,
    ) == (DESCRIPTION_MATCH_THRESHOLD, DESCRIPTION_MIN_WORD_PAIRS, DESCRIPTION_MIN_LENGTH_RATIO)
    assert _FROZEN._TURNED_DOWN_WINDOW == timedelta(days=TURNED_DOWN_WINDOW_DAYS)

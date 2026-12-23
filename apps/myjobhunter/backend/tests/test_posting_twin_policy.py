"""``posting_twin_policy`` and ``description_similarity``, and the backfill's frozen copy of them.

The frozen copy the ``postfp261222`` backfill uses (``alembic/frozen/posting_dedup_v1.py``) must decide every scenario as the app does:
otherwise a row the backfill kept is retired by the next fetch, or the reverse.
"""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, replace
from datetime import datetime, timedelta, timezone

import pytest

from app.core import company_key, description_similarity, posting_fingerprint
from app.core.description_similarity import containment, descriptions_match, word_pairs
from app.core.posting_twin_policy import (
    decide,
    is_kept,
    is_listed,
    is_turned_down,
    keeper_rank,
    matching_row,
    suppresses,
)
from tests.discovery_twin_cases import (
    boilerplate_snippet,
    edited_copy,
    job_text,
    nelnet_text,
    realistic_inbox,
    template_heavy_text,
)
from tests.migration_module import load_frozen, load_revision

_FROZEN = load_frozen("posting_dedup_v1")
_REVISION = load_revision("postfp261222_backfill_discovered_job_content_hash")
NOW = datetime(2026, 12, 22, 12, tzinfo=timezone.utc)
HASH = "a" * 64


@dataclass(frozen=True)
class Row:
    id: uuid.UUID = uuid.UUID(int=1)
    source: str = "jsearch"
    content_hash: str | None = HASH
    description: str | None = nelnet_text("LinkedIn")
    dismissed_at: datetime | None = None
    saved_at: datetime | None = None
    saved_before_dismissed_at: datetime | None = None
    promoted_application_id: uuid.UUID | None = None
    promoted_at: datetime | None = None
    updated_at: datetime = NOW - timedelta(days=1)
    discovered_at: datetime = NOW - timedelta(days=1)
    expired_at: datetime | None = None
    source_expires_at: datetime | None = None
    score: int | None = None


_APPLICATION = uuid.UUID(int=99)
_LONG_AGO = NOW - timedelta(days=120)
SCENARIOS: dict[str, Row] = {
    "inbox": Row(),
    "saved": Row(saved_at=NOW),
    "saved then dismissed": Row(dismissed_at=NOW, saved_before_dismissed_at=NOW),
    "dismissed": Row(dismissed_at=NOW - timedelta(days=3)),
    "dismissed long ago": Row(dismissed_at=_LONG_AGO, updated_at=_LONG_AGO),
    "dismissed long ago, listed lately": Row(dismissed_at=_LONG_AGO, updated_at=NOW - timedelta(days=10)),
    "applied": Row(promoted_application_id=_APPLICATION, promoted_at=NOW),
    "applied long ago": Row(promoted_application_id=_APPLICATION, promoted_at=_LONG_AGO, updated_at=_LONG_AGO),
    "expired": Row(expired_at=NOW - timedelta(days=2)),
    "closed": Row(source_expires_at=NOW - timedelta(days=2)),
    "closes later": Row(source_expires_at=NOW + timedelta(days=2)),
    "board": Row(source="greenhouse"),
    "scored": Row(score=80),
    "newer": Row(discovered_at=NOW),
    "unknown text": Row(description=None),
}


@pytest.mark.parametrize("name", SCENARIOS)
def test_the_frozen_policy_agrees_with_the_app(name: str) -> None:
    row = SCENARIOS[name]
    as_mapping = asdict(row)

    assert _FROZEN.is_kept(as_mapping) == is_kept(row)
    assert _FROZEN.is_listed(as_mapping, NOW) == is_listed(row, NOW)
    assert _FROZEN.suppresses(as_mapping, NOW) == suppresses(row, NOW)
    assert _FROZEN.is_turned_down(as_mapping) == is_turned_down(row)
    assert _FROZEN.keeper_rank(as_mapping, NOW) == keeper_rank(row, NOW)


def _words(prefix: str, count: int) -> list[str]:
    return [f"{prefix}{i}" for i in range(count)]


def _containment_pair(shared: int) -> tuple[str, str]:
    """A 100-pair text and a longer one sharing exactly ``shared`` of its pairs."""
    shorter = _words("a", 101)
    return " ".join(shorter), " ".join(shorter[: shared + 1] + _words("b", 100))


def _floor_text(pairs: int) -> str:
    """A text of exactly ``pairs`` distinct word pairs."""
    return " ".join(_words("w", pairs + 1))


def _ratio_pair(longer_pairs: int) -> tuple[str, str]:
    """A 50-pair text and a ``longer_pairs``-pair text containing it."""
    shorter = _words("s", 51)
    return " ".join(shorter), " ".join(shorter + _words("t", longer_pairs - 50))


_ODD_TEXTS = [
    None, "", "   ", "The", "Inc.", "C++ developer", "C# developer", "Ｓｒ． Ｅｎｇｉｎｅｅｒ", "Zu\u0308rich",
    "Remote – US", "On-site", "Work from home", "12345", "Engineer 🚀 rocket", "مهندس برمجيات أول",
    "高级软件工程师", "シニアソフトウェアエンジニア",
]
_SIMILARITY_CASES = [
    (nelnet_text("LinkedIn"), nelnet_text("Glassdoor")),
    (nelnet_text("LinkedIn"), edited_copy(nelnet_text("Indeed"))),
    (job_text("fintech", "jobot"), job_text("health", "jobot")),
    (template_heavy_text("one"), template_heavy_text("two")),
    (boilerplate_snippet(), template_heavy_text("one")),
    *(_containment_pair(shared) for shared in (79, 80, 81)),
    *((_floor_text(pairs), _floor_text(pairs)) for pairs in (19, 20, 49, 50)),
    *(_ratio_pair(longer) for longer in (100, 101)),
    *((text, text) for text in _ODD_TEXTS),
    (nelnet_text("Dice"), None),
    ("Apply now.", nelnet_text("Dice")),
]


@pytest.mark.parametrize(("first", "second"), _SIMILARITY_CASES)
def test_the_frozen_similarity_agrees_with_the_app(first: str | None, second: str | None) -> None:
    assert _FROZEN.descriptions_match(first, second) == descriptions_match(first, second)


def test_the_frozen_fingerprint_agrees_with_the_app_on_every_input() -> None:
    postings, _ = realistic_inbox()
    inputs = [
        (posting["company_name"], posting["title"], posting["location"], posting["remote_type"])
        for posting in postings
    ]
    for odd in _ODD_TEXTS:
        inputs += [
            (odd, "Senior Engineer", "Austin, TX", "onsite"),
            ("Nelnet", odd, "Austin, TX", "onsite"),
            ("Nelnet", "Senior Engineer", odd, "onsite"),
            ("Nelnet", "Senior Engineer", odd, "remote"),
            ("Unknown company", odd, odd, None),
            (odd, "Untitled role", None, "remote"),
        ]
    assert [_FROZEN.fingerprint(*parts) for parts in inputs] == [
        posting_fingerprint.posting_fingerprint(*parts) for parts in inputs
    ]
    names = [parts[0] for parts in inputs if parts[0]]
    assert [_FROZEN._company_key(name) for name in names] == [company_key.company_key(name) for name in names]


def test_the_frozen_patterns_are_the_app_s() -> None:
    assert _FROZEN._WORD.pattern == posting_fingerprint._WORD.pattern
    assert _FROZEN._JOINING_PUNCTUATION.pattern == posting_fingerprint._JOINING_PUNCTUATION.pattern
    assert _FROZEN._COMPANY_JOINING_PUNCTUATION.pattern == company_key._JOINING_PUNCTUATION.pattern
    assert _FROZEN._ON_SITE.pattern == posting_fingerprint._ON_SITE.pattern
    assert _FROZEN._WORK_FROM_HOME.pattern == posting_fingerprint._WORK_FROM_HOME.pattern
    assert _FROZEN._LOCATION_SEPARATORS.pattern == posting_fingerprint._LOCATION_SEPARATORS.pattern
    # Same alternatives, longest first; ones of equal length may come in another order.
    for name in ("_PLACE", "_US_REGION", "_REMOTE_FIELD"):
        frozen = getattr(_FROZEN, name).pattern.split("|")
        app = getattr(posting_fingerprint, name).pattern.split("|")
        assert sorted(frozen) == sorted(app), name
        assert [len(part) for part in frozen] == [len(part) for part in app], name
    assert _FROZEN._PLACE_CODES == posting_fingerprint._PLACE_CODES
    assert _FROZEN._DESCRIPTION_WORD.pattern == description_similarity._WORD.pattern


@pytest.mark.parametrize(("shared", "match"), [(79, False), (80, True), (81, True)])
def test_the_containment_boundary(shared: int, match: bool) -> None:
    assert descriptions_match(*_containment_pair(shared)) is match


@pytest.mark.parametrize(("pairs", "match"), [(19, None), (20, None), (49, None), (50, True)])
def test_the_word_pair_floor(pairs: int, match: bool | None) -> None:
    text = _floor_text(pairs)
    assert descriptions_match(text, text) is match


@pytest.mark.parametrize(("longer_pairs", "match"), [(100, True), (101, None)])
def test_the_length_ratio(longer_pairs: int, match: bool | None) -> None:
    """The shorter text (50 pairs) must have at least half the longer one's pairs."""
    assert descriptions_match(*_ratio_pair(longer_pairs)) is match


def test_the_threshold_splits_template_heavy_openings_and_keeps_edited_copies() -> None:
    """Fails if the threshold drifts either way: two openings sharing a 70% template are
    ~0.70 contained (a merge at 0.3), a reformatted copy ~0.84 (apart at 0.95)."""
    assert descriptions_match(template_heavy_text("one"), template_heavy_text("two")) is False
    assert descriptions_match(nelnet_text("LinkedIn"), edited_copy(nelnet_text("Indeed"))) is True


def test_a_boilerplate_snippet_is_never_a_copy_of_a_full_opening() -> None:
    assert descriptions_match(boilerplate_snippet(), template_heavy_text("one")) is None


@pytest.mark.parametrize("names", [
    ("inbox", "scored", "newer"), ("saved", "board", "inbox"), ("applied", "expired", "inbox"),
    ("dismissed", "inbox"), ("dismissed long ago", "inbox"), ("applied long ago", "inbox"),
    ("saved then dismissed", "inbox"), ("expired", "closed"), ("closes later", "board"),
])
def test_a_new_listing_is_held_back_exactly_when_the_backfill_keeps_no_row(names: tuple[str, ...]) -> None:
    """After the backfill, a new copy of the posting is skipped iff the backfill kept no copy."""
    rows = [replace(SCENARIOS[name], id=uuid.UUID(int=i + 1)) for i, name in enumerate(names)]
    planned = _REVISION._keep_one([asdict(row) for row in rows], HASH, NOW)
    after = [replace(row, content_hash=planned[row.id][0]) for row in rows if planned[row.id][0] is not None]
    kept = [row for row in after if row.dismissed_at is None]

    action = decide(None, after, source="jsearch", content_hash=HASH, now=NOW)

    assert (action == "skip") == (not kept and any(suppresses(row, NOW) for row in rows))
    if kept and is_listed(kept[0], NOW):
        assert action in ("confirm", "confirm_take_over")


def _backfill(rows: list[Row]) -> tuple[int, dict[uuid.UUID, tuple[str | None, bool]]]:
    """``plan`` on one fingerprint's rows: the number of postings, and row id ->
    (content_hash, expired as a copy)."""
    decided: dict[uuid.UUID, tuple[str | None, bool]] = {}
    postings = _REVISION._postings([asdict(row) for row in rows], NOW)
    for index, posting in enumerate(postings):
        decided.update(_REVISION._keep_one(posting, f"posting-{index}", NOW))
    return len(postings), decided


_COPY = Row(id=uuid.UUID(int=2), content_hash=None, description=nelnet_text("Indeed"), discovered_at=NOW)


@pytest.mark.parametrize("name", SCENARIOS)
def test_the_backfill_folds_a_copy_in_exactly_when_the_app_would(name: str) -> None:
    """A stored row plus a later listing of the same text: the backfill makes them one
    posting, and expires one of them, iff the app, fetching that listing, would find
    the stored row's posting."""
    stored = SCENARIOS[name]
    found = matching_row(_COPY.description, [stored], NOW) is not None
    postings, decided = _backfill([stored, _COPY])
    assert (postings == 1) == found
    assert any(expire for _, expire in decided.values()) == found


def test_the_backfill_matches_directly_not_through_a_chain_as_the_app_does() -> None:
    """B matches A and C matches only B. The app stores A, folds B into it, and finds no
    posting for C (it compares C with A, the holder); the backfill does the same."""
    words = _words("c", 141)
    a, b, c = (" ".join(words[start:start + 101]) for start in (0, 20, 40))
    rows = [
        Row(id=uuid.UUID(int=1), saved_at=NOW, description=a),
        Row(id=uuid.UUID(int=2), content_hash=None, description=b, discovered_at=NOW - timedelta(hours=2)),
        Row(id=uuid.UUID(int=3), content_hash=None, description=c, discovered_at=NOW - timedelta(hours=1)),
    ]
    assert descriptions_match(b, a) and descriptions_match(c, b) and not descriptions_match(c, a)
    assert matching_row(b, rows[:1], NOW) == rows[0]
    assert matching_row(c, rows[:1], NOW) is None

    postings, decided = _backfill(rows)

    assert postings == 2
    assert decided[rows[1].id] == (None, True)
    assert decided[rows[2].id][1] is False and decided[rows[2].id][0] != decided[rows[0].id][0]


def test_an_application_older_than_the_window_does_not_hold_back_a_new_listing() -> None:
    stored = SCENARIOS["applied long ago"]
    _, decided = _backfill([stored, _COPY])
    assert decided[stored.id][1] is False and decided[_COPY.id][1] is False
    assert decided[stored.id][0] != decided[_COPY.id][0]


def test_containment_is_the_shorter_text_s_share_with_both_counts() -> None:
    shorter, longer = _containment_pair(80)
    assert containment(word_pairs(longer), word_pairs(shorter)) == (0.8, 100, 180)
    assert containment(frozenset(), word_pairs(shorter)) == (0.0, 0, 100)


def test_near_identical_copies_match() -> None:
    assert descriptions_match(nelnet_text("LinkedIn"), nelnet_text("Glassdoor")) is True


def test_one_agency_s_two_clients_do_not_match() -> None:
    assert descriptions_match(job_text("fintech", "jobot"), job_text("health", "jobot")) is False


@pytest.mark.parametrize("other", [None, "", "Apply now on our site."])
def test_too_little_text_is_undetermined(other: str | None) -> None:
    assert descriptions_match(nelnet_text("Dice"), other) is None


def test_a_snippet_holder_does_not_absorb_full_openings() -> None:
    snippet = Row(description=boilerplate_snippet())
    assert matching_row(template_heavy_text("one"), [snippet], NOW) is None


def test_matching_row_skips_rows_turned_down_before_the_window() -> None:
    old = Row(dismissed_at=_LONG_AGO, updated_at=_LONG_AGO)
    assert matching_row(nelnet_text("Indeed"), [old], NOW) is None
    recent = replace(old, dismissed_at=NOW)
    assert matching_row(nelnet_text("Indeed"), [recent], NOW) == recent


def test_matching_row_needs_matching_text() -> None:
    assert matching_row(job_text("other"), [Row()], NOW) is None
    assert matching_row(None, [Row()], NOW) is None
    assert matching_row(nelnet_text("Indeed"), [Row(content_hash=None)], NOW) is None


@pytest.mark.parametrize(("own", "posting", "source", "action"), [
    (None, [], "jsearch", "insert"),
    (None, [Row()], "jsearch", "confirm"),
    (None, [Row()], "greenhouse", "confirm_take_over"),
    (None, [Row(promoted_application_id=_APPLICATION, promoted_at=NOW)], "greenhouse", "confirm"),
    (None, [Row(dismissed_at=NOW)], "jsearch", "skip"),
    (None, [Row(promoted_application_id=_APPLICATION, promoted_at=NOW, expired_at=NOW)], "jsearch", "skip"),
    (None, [Row(expired_at=NOW)], "jsearch", "revive"),
    (Row(id=uuid.UUID(int=2), dismissed_at=NOW, content_hash=None), [Row()], "jsearch", "refresh"),
    (Row(id=uuid.UUID(int=2), content_hash=None), [], "jsearch", "refresh"),
    (Row(id=uuid.UUID(int=2), content_hash=None), [Row(dismissed_at=NOW)], "jsearch", "retire"),
    (Row(id=uuid.UUID(int=2), content_hash=None, saved_at=NOW), [Row(dismissed_at=NOW)], "jsearch", "refresh"),
    (Row(id=uuid.UUID(int=2), content_hash=None, saved_at=NOW), [Row()], "jsearch", "refresh_without_hash"),
    (Row(id=uuid.UUID(int=2), content_hash=None, saved_at=NOW), [Row(expired_at=NOW)], "jsearch", "hand_over"),
    (Row(id=uuid.UUID(int=2), content_hash=None), [Row()], "jsearch", "retire_confirm"),
    (Row(id=uuid.UUID(int=2), source="greenhouse", content_hash=None), [Row(saved_at=NOW)], "greenhouse",
     "retire_confirm"),
    (Row(id=uuid.UUID(int=2), source="greenhouse", content_hash=None), [Row()], "greenhouse", "hand_over"),
    (Row(id=uuid.UUID(int=2), content_hash=None), [Row(expired_at=NOW)], "jsearch", "hand_over"),
])
def test_decide(own: Row | None, posting: list[Row], source: str, action: str) -> None:
    assert decide(own, posting, source=source, content_hash=HASH, now=NOW) == action

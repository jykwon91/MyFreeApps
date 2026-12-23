"""``posting_twin_policy`` and ``description_similarity``, and the backfill's frozen copy of them.

The frozen copy in ``postfp261222`` must decide every scenario as the app does:
otherwise a row the backfill kept is retired by the next fetch, or the reverse.
"""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, replace
from datetime import datetime, timedelta, timezone

import pytest

from app.core.description_similarity import descriptions_match
from app.core.posting_twin_policy import (
    decide,
    is_kept,
    is_listed,
    keeper_rank,
    matching_posting,
    suppresses,
)
from tests.discovery_twin_cases import job_text, nelnet_text
from tests.migration_module import load_revision

_FROZEN = load_revision("postfp261222_backfill_discovered_job_content_hash")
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
}


@pytest.mark.parametrize("name", SCENARIOS)
def test_the_frozen_policy_agrees_with_the_app(name: str) -> None:
    row = SCENARIOS[name]
    as_mapping = asdict(row)

    assert _FROZEN.is_kept(as_mapping) == is_kept(row)
    assert _FROZEN.is_listed(as_mapping, NOW) == is_listed(row, NOW)
    assert _FROZEN.suppresses(as_mapping, NOW) == suppresses(row, NOW)
    assert _FROZEN.keeper_rank(as_mapping, NOW) == keeper_rank(row, NOW)


@pytest.mark.parametrize(("first", "second"), [
    (nelnet_text("LinkedIn"), nelnet_text("Glassdoor")),
    (job_text("fintech", "jobot"), job_text("health", "jobot")),
    (nelnet_text("Dice"), None),
    ("Apply now.", nelnet_text("Dice")),
])
def test_the_frozen_similarity_agrees_with_the_app(first: str | None, second: str | None) -> None:
    assert _FROZEN.descriptions_match(first, second) == descriptions_match(first, second)


@pytest.mark.parametrize("names", [
    ("inbox", "scored", "newer"), ("saved", "board", "inbox"), ("applied", "expired", "inbox"),
    ("dismissed", "inbox"), ("dismissed long ago", "inbox"), ("applied long ago", "inbox"),
    ("saved then dismissed", "inbox"), ("expired", "closed"), ("closes later", "board"),
])
def test_a_new_listing_is_held_back_exactly_when_the_backfill_keeps_no_row(names: tuple[str, ...]) -> None:
    """After the backfill, a new copy of the posting is skipped iff the backfill kept no copy."""
    rows = [replace(SCENARIOS[name], id=uuid.UUID(int=i + 1)) for i, name in enumerate(names)]
    planned = _FROZEN._keep_one([asdict(row) for row in rows], HASH, NOW)
    after = [replace(row, content_hash=planned[row.id][0]) for row in rows if planned[row.id][0] is not None]
    kept = [row for row in after if row.dismissed_at is None]

    action = decide(None, after, source="jsearch", content_hash=HASH, now=NOW)

    assert (action == "skip") == (not kept and any(suppresses(row, NOW) for row in rows))
    if kept and is_listed(kept[0], NOW):
        assert action in ("confirm", "confirm_take_over")


def test_near_identical_copies_match() -> None:
    assert descriptions_match(nelnet_text("LinkedIn"), nelnet_text("Glassdoor")) is True


def test_one_agency_s_two_clients_do_not_match() -> None:
    assert descriptions_match(job_text("fintech", "jobot"), job_text("health", "jobot")) is False


@pytest.mark.parametrize("other", [None, "", "Apply now on our site."])
def test_too_little_text_is_undetermined(other: str | None) -> None:
    assert descriptions_match(nelnet_text("Dice"), other) is None


def test_matching_posting_skips_rows_turned_down_before_the_window() -> None:
    old = Row(dismissed_at=_LONG_AGO, updated_at=_LONG_AGO)
    assert matching_posting(nelnet_text("Indeed"), [old], NOW) is None
    assert matching_posting(nelnet_text("Indeed"), [replace(old, dismissed_at=NOW)], NOW) == HASH


def test_matching_posting_needs_matching_text() -> None:
    assert matching_posting(job_text("other"), [Row()], NOW) is None
    assert matching_posting(None, [Row()], NOW) is None
    assert matching_posting(nelnet_text("Indeed"), [Row(content_hash=None)], NOW) is None


@pytest.mark.parametrize(("own", "posting", "source", "action"), [
    (None, [], "jsearch", "insert"),
    (None, [Row()], "jsearch", "confirm"),
    (None, [Row()], "greenhouse", "confirm_take_over"),
    (None, [Row(promoted_application_id=_APPLICATION, promoted_at=NOW)], "greenhouse", "confirm"),
    (None, [Row(dismissed_at=NOW)], "jsearch", "skip"),
    (None, [Row(promoted_application_id=_APPLICATION, promoted_at=NOW, expired_at=NOW)], "jsearch", "skip"),
    (None, [Row(expired_at=NOW)], "jsearch", "revive"),
    (None, [Row(promoted_application_id=_APPLICATION, promoted_at=_LONG_AGO, updated_at=_LONG_AGO,
                expired_at=_LONG_AGO)], "jsearch", "insert_separate"),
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
    (Row(id=uuid.UUID(int=2), content_hash=None),
     [Row(promoted_application_id=_APPLICATION, promoted_at=_LONG_AGO, updated_at=_LONG_AGO,
          expired_at=_LONG_AGO)], "jsearch", "refresh_separate"),
])
def test_decide(own: Row | None, posting: list[Row], source: str, action: str) -> None:
    assert decide(own, posting, source=source, content_hash=HASH, now=NOW) == action

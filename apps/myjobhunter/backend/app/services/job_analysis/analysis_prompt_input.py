"""Builds the user-message body for the job-analysis prompt.

One builder serves both the interactive Analyze-a-job path and discovery
scoring, so Claude sees the same shape of input on every surface:

1. the candidate profile snapshot (JSON),
2. a delimited block of the posting's structured facts,
3. the job description, cut to whatever budget the first two leave.

The description is last and is the only part that is shortened, so a long
description can never push the facts out of the prompt.
"""
from __future__ import annotations

import json
from datetime import datetime
from decimal import Decimal

from app.services.job_analysis.posting_facts import PostingFacts

NOT_PROVIDED = "not provided"
DESCRIPTION_TRUNCATED_NOTE = "\n\n[description truncated to fit the input limit]"
# One fact value (a title, a location, a publisher name) never needs more than this.
_MAX_FACT_CHARS = 300

_FACTS_HEADER = (
    "# Posting facts (structured, from the job source)\n\n"
    "These come from the source's own fields, not from the description. "
    f"\"{NOT_PROVIDED}\" means the source did not supply that field; the "
    "description below may still state it."
)


def _text_or_missing(value: str | None) -> str:
    cleaned = " ".join(value.split()) if value else ""
    return cleaned[:_MAX_FACT_CHARS] if cleaned else NOT_PROVIDED


def _format_amount(amount: Decimal | float) -> str:
    number = float(amount)
    return f"{number:,.0f}" if number == int(number) else f"{number:,.2f}"


def _format_salary(facts: PostingFacts) -> str:
    low, high = facts.salary_min, facts.salary_max
    if low is None and high is None:
        return NOT_PROVIDED
    if low is not None and high is not None:
        amount = _format_amount(low) if low == high else f"{_format_amount(low)} to {_format_amount(high)}"
    else:
        known = low if low is not None else high
        assert known is not None
        amount = f"{'at least' if low is not None else 'up to'} {_format_amount(known)}"
    currency = facts.salary_currency or "currency not provided"
    period = f"per {facts.salary_period}" if facts.salary_period else "period not provided"
    return f"{amount} ({currency}, {period})"


def _format_date(value: datetime | None) -> str:
    return value.date().isoformat() if value else NOT_PROVIDED


def format_posting_facts(facts: PostingFacts) -> str:
    """Render ``facts`` as the delimited prompt block, naming every missing field."""
    lines = [
        f"- Title: {_text_or_missing(facts.title)}",
        f"- Company: {_text_or_missing(facts.company)}",
        f"- Location: {_text_or_missing(facts.location)}",
        f"- Remote type: {_text_or_missing(facts.remote_type)}",
        f"- Salary: {_format_salary(facts)}",
        f"- Posted: {_format_date(facts.posted_at)}",
        f"- First seen: {_format_date(facts.first_seen_at)}",
        f"- Publisher / source: {_text_or_missing(facts.publisher)}",
    ]
    return _FACTS_HEADER + "\n\n" + "\n".join(lines)


def build_user_content(
    *,
    snapshot: dict,
    jd_text: str,
    facts: PostingFacts | None,
    max_chars: int,
) -> str:
    """Compose the user message: profile, then posting facts, then the description.

    ``max_chars`` is the model-input cap (``claude_service.MAX_TEXT_CHARS``, where
    it cuts the tail). The profile and facts are reserved first; the description gets the
    rest and is cut with a visible note, never silently.
    """
    profile_json = json.dumps(snapshot, ensure_ascii=False, indent=2)
    prefix = (
        "# Candidate profile (JSON)\n\n"
        f"{profile_json}\n\n"
        f"{format_posting_facts(facts or PostingFacts())}\n\n"
        "# Job description (plain text)\n\n"
    )
    budget = max(0, max_chars - len(prefix))
    if len(jd_text) > budget:
        keep = max(0, budget - len(DESCRIPTION_TRUNCATED_NOTE))
        jd_text = jd_text[:keep] + DESCRIPTION_TRUNCATED_NOTE
    return prefix + jd_text

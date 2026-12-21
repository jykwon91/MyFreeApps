"""Builds the user-message body for the job-analysis prompt.

One builder serves both the interactive Analyze-a-job path and discovery
scoring, so Claude sees the same shape of input on every surface. Three tagged
parts, in order:

1. ``<candidate_profile>``: the profile snapshot (JSON),
2. ``<posting_facts>``: today's date and the posting's structured facts,
3. ``<job_description>``: the description, cut to whatever budget the first two
   leave.

The description is last and is the only part that is shortened, so a long
description can never push the facts out of the prompt. Closing tags inside any
untrusted value are defanged so a posting cannot end its own tag early.
"""
from __future__ import annotations

import json
import math
from collections.abc import Callable
from datetime import datetime, timezone
from decimal import Decimal

from app.services.job_analysis.posting_facts import PostingFacts

NOT_PROVIDED = "not provided"
NO_STRUCTURED_FACTS = "No structured facts (pasted text): use the description."
DESCRIPTION_TRUNCATED_NOTE = "\n\n[description truncated to fit the input limit]"
# One fact value (a title, a location, a publisher name) never needs more than this.
_MAX_FACT_CHARS = 300
_CLOSING_TAGS = ("</candidate_profile>", "</posting_facts>", "</job_description>")
_PERIOD_WORDS = {"annual": "year", "monthly": "month", "hourly": "hour"}

_FACTS_INTRO = (
    "These come from the source's own fields, not from the description. "
    f"\"{NOT_PROVIDED}\" means the source did not supply that field; the "
    "description may still state it."
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def finite_or_none(value: Decimal | float | None) -> Decimal | float | None:
    """``value`` unless it is NaN or infinite, which are not amounts."""
    return value if value is not None and math.isfinite(value) else None


def _defang(text: str) -> str:
    for tag in _CLOSING_TAGS:
        text = text.replace(tag, tag.replace("</", "<\\/"))
    return text


def _text_or_missing(value: str | None) -> str:
    cleaned = " ".join(value.split()) if value else ""
    return _defang(cleaned[:_MAX_FACT_CHARS]) if cleaned else NOT_PROVIDED


def _format_amount(amount: Decimal | float) -> str:
    number = float(amount)
    return f"{number:,.0f}" if number == int(number) else f"{number:,.2f}"


def _format_salary(facts: PostingFacts) -> str:
    low, high = finite_or_none(facts.salary_min), finite_or_none(facts.salary_max)
    if low is not None and high is not None:
        low, high = min(low, high), max(low, high)
        amount = _format_amount(low) if low == high else f"{_format_amount(low)} to {_format_amount(high)}"
    elif low is not None:
        amount = f"at least {_format_amount(low)}"
    elif high is not None:
        amount = f"up to {_format_amount(high)}"
    else:
        return NOT_PROVIDED
    currency = _text_or_missing(facts.salary_currency)
    period = _PERIOD_WORDS.get(facts.salary_period or "", facts.salary_period)
    return f"{amount} (currency: {currency}, per: {_text_or_missing(period)})"


def _format_date(value: datetime | None) -> str:
    return value.date().isoformat() if value else NOT_PROVIDED


def format_posting_facts(facts: PostingFacts | None, *, today: datetime) -> str:
    """Render the body of the ``<posting_facts>`` tag, naming every missing field."""
    lines = [f"Today (UTC): {today.astimezone(timezone.utc).date().isoformat()}"]
    if facts is None:
        return "\n".join([*lines, NO_STRUCTURED_FACTS])
    lines += [
        _FACTS_INTRO,
        f"- Title: {_text_or_missing(facts.title)}",
        f"- Company: {_text_or_missing(facts.company)}",
        f"- Location: {_text_or_missing(facts.location)}",
        f"- Remote type: {_text_or_missing(facts.remote_type)}",
        f"- Salary: {_format_salary(facts)}",
        f"- Posted: {_format_date(facts.posted_at)}",
    ]
    if facts.last_updated_at:
        lines.append(f"- Last updated: {_format_date(facts.last_updated_at)}")
    lines += [
        f"- First seen: {_format_date(facts.first_seen_at)}",
        f"- Publisher / source: {_text_or_missing(facts.publisher)}",
    ]
    return "\n".join(lines)


def build_user_content(
    *,
    snapshot: dict,
    jd_text: str,
    facts: PostingFacts | None,
    max_chars: int,
    clock: Callable[[], datetime] = _utc_now,
) -> str:
    """Compose the user message: profile, then posting facts, then the description.

    ``max_chars`` is the model-input cap (``claude_service.MAX_TEXT_CHARS``, where
    it cuts the tail). The profile and facts are reserved first; the description
    gets the rest and is cut with a visible note, never silently.
    """
    profile_json = _defang(json.dumps(snapshot, ensure_ascii=False, indent=2))
    prefix = (
        f"<candidate_profile>\n{profile_json}\n</candidate_profile>\n\n"
        f"<posting_facts>\n{format_posting_facts(facts, today=clock())}\n</posting_facts>\n\n"
        "<job_description>\n"
    )
    suffix = "\n</job_description>"
    jd_text = _defang(jd_text)
    budget = max(0, max_chars - len(prefix) - len(suffix))
    if len(jd_text) > budget:
        keep = max(0, budget - len(DESCRIPTION_TRUNCATED_NOTE))
        jd_text = jd_text[:keep] + DESCRIPTION_TRUNCATED_NOTE
    return prefix + jd_text + suffix

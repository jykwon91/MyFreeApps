"""The operator's preferences, applied to a fetch's postings before they're saved."""
from __future__ import annotations

import logging
import uuid
from typing import Any

from app.core.currency_code import normalize_currency_code
from app.services.discovery.industry_denylists import expand_excluded_keywords
from app.services.discovery.salary_annualizer import (
    has_convertible_period,
    has_usable_amount,
    is_below_annual_floor,
    is_floor_currency,
)

logger = logging.getLogger(__name__)


def _period_label(period: object) -> str:
    """A fixed label for a period that can't be converted, so the log never echoes posting data."""
    return "missing" if period is None else "unrecognised"


def _currency_label(currency: object) -> str:
    """A fixed label for a currency that can't meet the dollar floor, so the log never echoes posting data."""
    if currency is None:
        return "missing"
    return "other" if normalize_currency_code(currency) else "unrecognised"


def apply_post_fetch_filters(
    postings: list[dict],
    config: dict[str, Any],
    *,
    source_id: uuid.UUID | None = None,
) -> list[dict]:
    """Drop postings that match operator-configured exclusions.

    Two filters today, both stored on ``discovery_sources.config``:

    1. ``min_salary_usd`` (int, optional) — drop postings whose
       ``salary_min``, converted to a yearly amount using
       ``salary_period``, is below the floor. The floor is a dollar
       amount, so only a ``USD`` salary is compared. Postings with no
       salary, a salary in another or an unstated currency, or a salary
       whose period is missing or unrecognised, pass through (we can't
       tell what it pays, and dropping a valid job is the worse error);
       each such skip is counted in the log.

    2. ``excluded_keywords`` (list[str], optional) — case-insensitive
       substring match against title + company_name + description +
       source_publisher. One unified list lets the operator block
       specific companies ("lockheed"), industries ("defense",
       "government"), and title words ("junior", "intern") through one
       UI.
    """
    min_salary_raw = config.get("min_salary_usd")
    try:
        min_salary = float(min_salary_raw) if min_salary_raw is not None else None
    except (TypeError, ValueError):
        min_salary = None

    # Two sources of excluded keywords merged together:
    #   - operator's custom strings on ``config.excluded_keywords``
    #   - industry chip expansions on ``config.excluded_industry_chips``
    # ``expand_excluded_keywords`` deduplicates + lowercases.
    raw_custom = config.get("excluded_keywords")
    raw_chips = config.get("excluded_industry_chips")
    excluded_lower = expand_excluded_keywords(
        chips=raw_chips if isinstance(raw_chips, list) else None,
        custom_keywords=raw_custom if isinstance(raw_custom, list) else None,
    )

    if min_salary is None and not excluded_lower:
        return postings

    kept: list[dict] = []
    floor_skipped_periods: list[str] = []
    floor_skipped_currencies: list[str] = []
    for p in postings:
        # Salary floor: skip only when the min, as a yearly amount, is
        # below the floor. Anything unknown (no min, no usable period)
        # = pass-through.
        if min_salary is not None:
            currency = p.get("salary_currency")
            below = is_below_annual_floor(p.get("salary_min"), p.get("salary_period"), currency, min_salary)
            if below:
                continue
            # Counted only when the amount is usable and the floor still couldn't
            # be applied: the currency first (nothing converts it), else the period.
            period = p.get("salary_period")
            if below is None and has_usable_amount(p.get("salary_min")):
                if not is_floor_currency(currency):
                    floor_skipped_currencies.append(_currency_label(currency))
                elif not has_convertible_period(period):
                    floor_skipped_periods.append(_period_label(period))

        # Excluded keywords: substring match in any of the visible
        # text fields. A single match is enough to drop the posting.
        if excluded_lower:
            haystack = " ".join(
                str(p.get(field) or "").lower()
                for field in ("title", "company_name", "description", "source_publisher")
            )
            if any(kw in haystack for kw in excluded_lower):
                continue

        kept.append(p)

    if floor_skipped_periods:
        logger.info(
            "salary floor skipped for %d of %d postings (unknown period) source=%s periods=%s",
            len(floor_skipped_periods),
            len(postings),
            source_id,
            sorted(set(floor_skipped_periods)),
        )

    if floor_skipped_currencies:
        logger.info(
            "salary floor skipped for %d of %d postings (not a USD salary) source=%s currencies=%s",
            len(floor_skipped_currencies),
            len(postings),
            source_id,
            sorted(set(floor_skipped_currencies)),
        )

    return kept

"""Tavily Search API client for MJH company research.

Fail-loud policy:
- If ``tavily_api_key`` is empty and we are NOT in development mode (detected
  by the app's ``ENVIRONMENT=development``, set explicitly), raises ``TavilyNotConfiguredError`` at
  first use so the problem is immediately visible.
- If empty and in development mode, returns a stub response with a warning log
  so local dev can exercise the research pipeline without a live API key.

Public entry-points: ``search_company`` and ``search_company_overview`` — each returns
a list of ``TavilyResult`` dicts suitable for building the research prompt.

Every real search is paid for: it needs the request's ``AiBudget`` and is counted against the
global AI ceiling and the real-spend ledger (``tavily_spend.metered_search``). The dev stub and a
missing key send nothing and cost nothing.
"""
from __future__ import annotations

import logging
import uuid
from decimal import Decimal, InvalidOperation
from typing import TypedDict

import httpx

from app.core.config import settings
from app.services.ai_usage import tavily_spend
from app.services.ai_usage.ai_budget import AiBudget

logger = logging.getLogger(__name__)

_TAVILY_SEARCH_URL = "https://api.tavily.com/search"
_TIMEOUT_SECONDS = 30.0
_MAX_RESULTS = 10


class TavilyNotConfiguredError(RuntimeError):
    """Raised when TAVILY_API_KEY is absent in a non-development environment."""


class TavilyInvalidResponseError(RuntimeError):
    """Raised when Tavily returns a 2xx with a non-JSON or unparseable body."""


class TavilyResult(TypedDict):
    url: str
    title: str | None
    content: str | None
    score: float | None
    source_type: str


def _is_dev_environment() -> bool:
    # Explicit only: an env file without ENVIRONMENT falls back to
    # "development", and that must not turn on fake results in production.
    return settings.environment_is_explicit and settings.environment == "development"


def _classify_source_type(url: str) -> str:
    """Infer a research_sources.source_type value from the URL."""
    lower = url.lower()
    if "glassdoor.com" in lower:
        return "glassdoor"
    if "teamblind.com" in lower or "blind.com" in lower:
        return "teamblind"
    if "reddit.com" in lower:
        return "reddit"
    if "levels.fyi" in lower:
        return "levels"
    if "payscale.com" in lower:
        return "payscale"
    # Official or press sources
    for official_indicator in ("/about", "/careers", "/jobs", "/press", "/blog"):
        if official_indicator in lower:
            return "official"
    return "other"


def _build_query(company_name: str, domain: str | None) -> str:
    """Build a targeted Tavily query for company research."""
    parts = [f"{company_name} company reviews"]
    if domain:
        parts.append(f"OR site:{domain}")
    parts.append("employee reviews culture compensation")
    return " ".join(parts)


def _build_overview_query(company_name: str, domain: str | None) -> str:
    """Build a Tavily query targeting company description / products.

    Different shape from ``_build_query``: targets the company's own
    site, news, wikipedia, crunchbase. Powers the ``description`` and
    ``products_for_you`` fields on CompanyResearch.
    """
    parts = [f"{company_name} what does company do products services"]
    if domain:
        parts.append(f"OR site:{domain}")
    return " ".join(parts)


def _measured_credits(data: dict) -> Decimal | None:
    """The credits Tavily reports having charged (``usage.credits``), or None when it reports none."""
    usage = data.get("usage")
    credits = usage.get("credits") if isinstance(usage, dict) else None
    if isinstance(credits, bool) or credits is None:
        return None
    try:
        measured = Decimal(str(credits))
    except InvalidOperation:
        return None
    # NaN and infinity (also 1e400, which is finite as text but overflows the price) are not credits.
    if not measured.is_finite() or measured < 0:
        return None
    return measured


async def _search(
    payload: dict, *, budget: AiBudget, user_id: uuid.UUID, context_id: uuid.UUID | None,
) -> list[TavilyResult]:
    """Send one counted search (``payload`` plus the shared options) and parse its results."""
    async with tavily_spend.metered_search(budget, user_id=user_id, context_id=context_id) as meter:
        async with httpx.AsyncClient(timeout=_TIMEOUT_SECONDS) as client:
            response = await client.post(
                _TAVILY_SEARCH_URL,
                json={
                    "api_key": settings.tavily_api_key,
                    "search_depth": "advanced",
                    "include_answer": False,
                    "include_raw_content": False,
                    "include_usage": True,
                    "max_results": _MAX_RESULTS,
                    **payload,
                },
            )
            response.raise_for_status()
            try:
                data = response.json()
            except ValueError as exc:
                raise TavilyInvalidResponseError(
                    f"Tavily search returned 2xx but body could not be parsed as JSON"
                    f" (len={len(response.content)}): {exc}"
                ) from exc
        credits = _measured_credits(data)
        if credits is not None:
            meter.measured(credits)

    return [
        TavilyResult(
            url=r.get("url", ""),
            title=r.get("title"),
            content=r.get("content"),
            score=r.get("score"),
            source_type=_classify_source_type(r.get("url", "")),
        )
        for r in data.get("results", [])
        if r.get("url")
    ]


async def search_company(
    company_name: str,
    domain: str | None = None,
    *,
    budget: AiBudget,
    user_id: uuid.UUID,
    context_id: uuid.UUID | None = None,
) -> list[TavilyResult]:
    """Search Tavily for company research on ``company_name``.

    Args:
        company_name: The company name to research.
        domain: Optional primary domain; used to build a tighter query.
        budget: The charge or allowance that pays for the search.
        user_id: Whose spend it is; scopes the extraction_logs row.
        context_id: The company, for the extraction_logs row.

    Returns:
        List of ``TavilyResult`` dicts with url, title, content, score, source_type.

    Raises:
        TavilyNotConfiguredError: if TAVILY_API_KEY is missing in non-dev.
        AiBudgetRefused: ``budget`` does not cover the search; nothing was sent.
        AiQuotaExceeded: real spend has reached the ceiling; nothing was sent.
        httpx.HTTPError: on network failures (counted, see ``tavily_spend``).
        httpx.HTTPStatusError: on non-2xx responses from Tavily.
    """
    if not settings.tavily_api_key:
        if _is_dev_environment():
            logger.warning(
                "TAVILY_API_KEY not configured — returning stub response for dev mode"
            )
            return _stub_results(company_name)
        raise TavilyNotConfiguredError(
            "TAVILY_API_KEY is not configured. "
            "Set TAVILY_API_KEY in the app's backend/.env.docker."
        )

    return await _search(
        {
            "query": _build_query(company_name, domain),
            "include_domains": [
                "glassdoor.com",
                "teamblind.com",
                "reddit.com",
                "levels.fyi",
                "payscale.com",
            ],
        },
        budget=budget, user_id=user_id, context_id=context_id,
    )


async def search_company_overview(
    company_name: str,
    domain: str | None = None,
    *,
    budget: AiBudget,
    user_id: uuid.UUID,
    context_id: uuid.UUID | None = None,
) -> list[TavilyResult]:
    """Search Tavily for company description / products / business model.

    Companion to ``search_company``. Where ``search_company`` is locked
    to review sites, this call has NO domain whitelist so the company's
    own site, news outlets, wikipedia, crunchbase can land in the
    prompt context — the inputs Claude needs to write the
    ``description`` and ``products_for_you`` fields.

    Returns the same TavilyResult shape; ``source_type`` is classified
    by URL heuristic (most will be ``official`` or ``other``).

    Takes the same arguments and raises the same exceptions as ``search_company``.
    """
    if not settings.tavily_api_key:
        if _is_dev_environment():
            logger.warning(
                "TAVILY_API_KEY not configured — returning stub overview for dev mode"
            )
            return _stub_overview_results(company_name)
        raise TavilyNotConfiguredError(
            "TAVILY_API_KEY is not configured. "
            "Set TAVILY_API_KEY in the app's backend/.env.docker."
        )

    return await _search(
        {"query": _build_overview_query(company_name, domain)},
        budget=budget, user_id=user_id, context_id=context_id,
    )


def _stub_results(company_name: str) -> list[TavilyResult]:
    """Development stub — returns fake results so the pipeline can be exercised."""
    return [
        TavilyResult(
            url=f"https://glassdoor.com/reviews/{company_name.lower().replace(' ', '-')}",
            title=f"{company_name} Reviews | Glassdoor",
            content=(
                f"Employees at {company_name} report a positive work environment. "
                "Culture is collaborative and compensation is competitive. "
                "Management is transparent and supportive. Work-life balance is good. "
                "Interview process involves 3-4 rounds including a technical screen."
            ),
            score=0.9,
            source_type="glassdoor",
        ),
        TavilyResult(
            url=f"https://reddit.com/r/cscareerquestions/search?q={company_name.replace(' ', '+')}",
            title=f"{company_name} — Reddit career discussion",
            content=(
                f"Multiple engineers report {company_name} pays market rate or above. "
                "Benefits package is solid. Some reports of long hours during crunch periods. "
                "Overall sentiment is positive for senior roles."
            ),
            score=0.75,
            source_type="reddit",
        ),
    ]


def _stub_overview_results(company_name: str) -> list[TavilyResult]:
    """Dev stub for the description / overview Tavily call."""
    slug = company_name.lower().replace(" ", "-")
    return [
        TavilyResult(
            url=f"https://www.{slug}.com/about",
            title=f"About {company_name}",
            content=(
                f"{company_name} builds software products for mid-market customers. "
                "The flagship product is a workflow automation platform; secondary "
                "offerings include analytics dashboards and an integration marketplace. "
                "Revenue is primarily SaaS subscriptions with a usage-based component."
            ),
            score=0.95,
            source_type="official",
        ),
        TavilyResult(
            url=f"https://en.wikipedia.org/wiki/{slug}",
            title=f"{company_name} - Wikipedia",
            content=(
                f"{company_name} is a privately held software company founded in 2014. "
                "The company employs approximately 200 staff across engineering, "
                "product, and customer success."
            ),
            score=0.7,
            source_type="other",
        ),
    ]

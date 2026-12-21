"""Maps a stored discovered posting to the facts the fit scorer is shown."""
from __future__ import annotations

from app.core.discovery_placeholders import (
    LAST_UPDATED_ONLY_SOURCES,
    PLACEHOLDER_COMPANY,
    PLACEHOLDER_TITLE,
    UNKNOWN_REMOTE_TYPE,
)
from app.core.numbers import finite_or_none
from app.models.discovery.discovered_job import DiscoveredJob
from app.services.job_analysis.posting_facts import PostingFacts


def _unless(value: str | None, placeholder: str) -> str | None:
    return None if value == placeholder else value


def discovered_job_to_posting_facts(job: DiscoveredJob) -> PostingFacts:
    last_updated_only = job.source in LAST_UPDATED_ONLY_SOURCES
    return PostingFacts(
        title=_unless(job.title, PLACEHOLDER_TITLE),
        company=_unless(job.company_name, PLACEHOLDER_COMPANY),
        location=job.location,
        remote_type=_unless(job.remote_type, UNKNOWN_REMOTE_TYPE),
        salary_min=finite_or_none(job.salary_min),
        salary_max=finite_or_none(job.salary_max),
        salary_currency=job.salary_currency,
        salary_period=job.salary_period,
        posted_at=None if last_updated_only else job.posted_at,
        last_updated_at=job.posted_at if last_updated_only else None,
        first_seen_at=job.discovered_at,
        publisher=job.source_publisher,
    )

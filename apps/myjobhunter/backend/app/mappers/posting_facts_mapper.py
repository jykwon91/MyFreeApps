"""Maps a stored discovered posting to the facts the fit scorer is shown."""
from __future__ import annotations

from app.models.discovery.discovered_job import DiscoveredJob
from app.services.job_analysis.posting_facts import PostingFacts


def discovered_job_to_posting_facts(job: DiscoveredJob) -> PostingFacts:
    return PostingFacts(
        title=job.title,
        company=job.company_name,
        location=job.location,
        remote_type=job.remote_type,
        salary_min=job.salary_min,
        salary_max=job.salary_max,
        salary_currency=job.salary_currency,
        salary_period=job.salary_period,
        posted_at=job.posted_at,
        first_seen_at=job.discovered_at,
        publisher=job.source_publisher,
    )

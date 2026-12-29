"""Maps a job URL's extracted fields to the facts the fit scorer is shown."""
from __future__ import annotations

from app.services.extraction.jd_url_extractor import ExtractedJD
from app.services.job_analysis.posting_facts import PostingFacts


def extracted_jd_to_posting_facts(extracted: ExtractedJD) -> PostingFacts:
    return PostingFacts(
        title=extracted.title,
        company=extracted.company,
        location=extracted.location,
        remote_type=extracted.remote_type,
        salary_min=extracted.salary_min,
        salary_max=extracted.salary_max,
        salary_currency=extracted.salary_currency,
        salary_period=extracted.salary_period,
        posted_at=extracted.posted_at,
    )

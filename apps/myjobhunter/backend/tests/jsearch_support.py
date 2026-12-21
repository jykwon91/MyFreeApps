"""Shared JSearch test fixtures: a realistic result, the response envelope and a mock-transport client."""
from __future__ import annotations

from typing import Any


def ok_envelope(jobs: list[dict] | None = None) -> dict:
    if jobs is None:
        jobs = [realistic_job()]
    return {
        "status": "OK",
        "request_id": "test-request-id",
        "parameters": {"query": "test"},
        "data": {"jobs": jobs},
    }


def realistic_job(**overrides) -> dict:
    """One realistic JSearch result, keyed off the LinkedIn sample we
    saw during verification."""
    base: dict[str, Any] = {
        "job_id": "OPXeD-VFdi4f47z2AAAAAA==",
        "job_title": "NodeJS Fullstack Developer - Node & React",
        "employer_name": "Jobs via Dice",
        "employer_logo": "https://example.com/logo.png",
        "employer_website": None,
        "job_publisher": "LinkedIn",
        "job_employment_type": "Full-time",
        "job_apply_link": "https://www.linkedin.com/jobs/view/123",
        "job_apply_is_direct": False,
        "apply_options": [],
        "job_description": "Looking for a senior fullstack developer with 8+ years of experience.",
        "job_is_remote": False,
        "job_posted_at": "22 hours ago",
        "job_posted_at_timestamp": 1778094000,
        "job_posted_at_datetime_utc": "2026-05-06T19:00:00.000Z",
        "job_location": "Chicago, IL",
        "job_city": "Chicago",
        "job_state": "Illinois",
        "job_country": "US",
        "job_min_salary": None,
        "job_max_salary": None,
        "job_salary_period": None,
        "job_benefits": None,
    }
    base.update(overrides)
    return base

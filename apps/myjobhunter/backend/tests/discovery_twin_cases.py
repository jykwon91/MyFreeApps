"""Real-shaped discovery postings for the twin (cross-id, cross-source dedup) tests.

Measured on production (2026-12-21): 146 JSearch postings for one user, with
the same company and title up to 7 times (Nelnet's remote Senior Software
Engineer, once per publisher) in 8+ clusters. ``realistic_inbox`` rebuilds that
shape: the clusters, a company hiring one title in two cities, and singles.
"""
from __future__ import annotations

from typing import Any

from app.services.discovery.sources import jsearch

NELNET_PUBLISHERS = ("LinkedIn", "Indeed", "ZipRecruiter", "Glassdoor", "Nelnet Careers", "Built In", "Dice")

# (employer, title, city, state, remote, how many publishers list it)
_CLUSTERS: tuple[tuple[str, str, str, str, bool, int], ...] = (
    ("Nelnet", "Remote Senior Software Engineer", "Lincoln", "NE", True, 7),
    ("Nelnet, Inc.", "Senior Software Engineer - Remote", "Lincoln", "NE", True, 0),  # merges into the 7
    ("Jack Henry", "Senior Software Engineer", "Monett", "MO", True, 5),
    ("Paycom", "Sr. Software Engineer", "Oklahoma City", "OK", False, 4),
    ("Hy-Vee, Inc.", "Senior Software Engineer", "West Des Moines", "IA", False, 4),
    ("Garmin", "Software Engineer III", "Olathe", "KS", False, 3),
    ("Cerner Corporation", "Senior Software Engineer (Remote)", "Kansas City", "MO", True, 3),
    ("USAA", "Senior Software Engineer", "San Antonio", "TX", False, 3),
    ("Dell Technologies", "Senior Software Engineer", "Round Rock", "TX", False, 2),
    ("Dell Technologies", "Senior Software Engineer", "Austin", "TX", False, 2),  # another office
)
_PUBLISHERS = ("LinkedIn", "Indeed", "ZipRecruiter", "Glassdoor", "Company Site", "Built In", "Dice")


def jsearch_job(job_id: str, publisher: str, **fields: Any) -> dict[str, Any]:
    """A JSearch result as the API returns it (before ``jsearch._normalize``)."""
    return {
        "job_id": job_id,
        "job_publisher": publisher,
        "job_apply_link": f"https://{publisher.lower().replace(' ', '')}.example/{job_id}",
        "employer_name": "Nelnet",
        "job_title": "Remote Senior Software Engineer",
        "job_city": "Lincoln",
        "job_state": "NE",
        "job_country": "US",
        "job_is_remote": True,
        "job_description": f"Nelnet is hiring (via {publisher}).",
        "job_posted_at_datetime_utc": "2026-12-18T15:00:00.000Z",
        **fields,
    }


def nelnet_postings(prefix: str = "nel") -> list[dict[str, Any]]:
    """The measured cluster: one posting under seven publishers, each with its own id."""
    return [jsearch._normalize(jsearch_job(f"{prefix}-{i}", name)) for i, name in enumerate(NELNET_PUBLISHERS)]


def realistic_inbox() -> tuple[list[dict[str, Any]], int]:
    """146 normalized JSearch postings, and how many of them are distinct postings."""
    postings: list[dict[str, Any]] = []
    distinct = 0
    for employer, title, city, state, remote, copies in _CLUSTERS:
        distinct += 1 if copies else 0
        listed = copies or 2
        for i in range(listed):
            postings.append(jsearch._normalize(jsearch_job(
                f"{employer[:4]}-{city[:4]}-{title[:6]}-{i}", _PUBLISHERS[i % len(_PUBLISHERS)],
                employer_name=employer, job_title=title, job_city=city, job_state=state, job_is_remote=remote,
            )))
    for i in range(146 - len(postings)):
        postings.append(jsearch._normalize(jsearch_job(
            f"single-{i}", _PUBLISHERS[i % len(_PUBLISHERS)],
            employer_name=f"Company {i}", job_title="Backend Engineer", job_is_remote=i % 2 == 0,
        )))
        distinct += 1
    return postings, distinct

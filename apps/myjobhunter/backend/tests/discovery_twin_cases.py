"""Real-shaped discovery postings for the twin (cross-id, cross-source dedup) tests.

Measured on production (2026-12-21): 146 JSearch postings for one user, with
the same company and title up to 7 times (Nelnet's remote Senior Software
Engineer, once per publisher, near-identical text) in 8+ clusters.
``realistic_inbox`` rebuilds that shape, plus the listings that share a company,
title and location bucket but are different postings: a staffing agency's two
clients, two teams' remote requisitions at one employer, one employer's two
requisitions in one office, one title in two cities.
"""
from __future__ import annotations

import random
from typing import Any

from app.services.discovery.sources import jsearch

NELNET_PUBLISHERS = ("LinkedIn", "Indeed", "ZipRecruiter", "Glassdoor", "Nelnet Careers", "Built In", "Dice")
_PUBLISHERS = ("LinkedIn", "Indeed", "ZipRecruiter", "Glassdoor", "Company Site", "Built In", "Dice")

_VOCABULARY = (
    "build maintain scalable services payments platform data pipelines customers teams design review "
    "mentor engineers cloud infrastructure kubernetes python java typescript react postgres kafka "
    "observability reliability incidents roadmap product partners stakeholders requirements testing "
    "automation deploy release security compliance loans servicing education students borrowers "
    "healthcare claims patients records retail inventory logistics warehouse analytics reporting "
    "dashboards machine learning models features apis integrations vendors migration legacy modern "
    "monolith microservices latency throughput availability on call rotation agile sprint backlog "
    "estimates delivery quality code standards documentation onboarding growth ownership impact "
    "collaborate cross functional async remote office travel hardware firmware embedded devices "
    "navigation aviation fitness wearables mobile ios android web frontend backend full stack"
).split()

# Text every posting of one company (or one agency) carries: about us, benefits, EEO.
_BOILERPLATE = {
    "nelnet": "Nelnet is a diversified company helping customers achieve their dreams through education "
              "technology and financial services. We offer medical dental and vision coverage, a 401k "
              "match, paid time off and tuition reimbursement. Nelnet is an equal opportunity employer.",
    "jobot": "This Jobot Job is hosted by a recruiter on our team. Are you a fit? Easy Apply now by "
             "clicking the Apply button and sending us your resume. Jobot is an equal opportunity "
             "employer and considers all applicants without regard to protected status.",
    "default": "We offer competitive pay, medical dental and vision coverage, a retirement plan with a "
               "company match and generous paid time off. We are an equal opportunity employer and "
               "value a diverse workforce.",
}


def job_text(body_seed: str, company: str = "default", words: int = 220) -> str:
    """A job description: a body of its own (seeded) and the company's boilerplate."""
    rng = random.Random(body_seed)
    body = " ".join(rng.choice(_VOCABULARY) for _ in range(words))
    return f"{body}. {_BOILERPLATE.get(company, _BOILERPLATE['default'])}"


def template_heavy_text(body_seed: str, company: str = "acme") -> str:
    """An employer whose postings are ~70% one template (about us, benefits, process, EEO)
    and ~30% the opening's own section."""
    template = random.Random(f"template-{company}")
    intro = " ".join(template.choice(_VOCABULARY) for _ in range(90))
    outro = " ".join(template.choice(_VOCABULARY) for _ in range(90))
    body = random.Random(body_seed)
    own = " ".join(body.choice(_VOCABULARY) for _ in range(78))
    return f"{intro}. {own}. {outro}."


def boilerplate_snippet(company: str = "acme") -> str:
    """What an aggregator shows of such a posting: the template's opening and no body."""
    return template_heavy_text("unused", company).split(". ")[0]


def edited_copy(text: str, every: int = 12) -> str:
    """A publisher's reformatted copy: every ``every``-th word changed (~16% of word pairs)."""
    return " ".join("redacted" if i % every == every - 1 else word for i, word in enumerate(text.split()))


def nelnet_text(publisher: str) -> str:
    """The Nelnet posting as each publisher shows it: one text, a header of their own, one cut short."""
    text = job_text("nelnet-senior-swe", "nelnet")
    if publisher == "Glassdoor":
        return text[: int(len(text) * 0.7)] + "..."
    return f"Job via {publisher}. {text}"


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
        "job_description": nelnet_text(publisher),
        "job_posted_at_datetime_utc": "2026-12-18T15:00:00.000Z",
        **fields,
    }


def nelnet_postings(prefix: str = "nel") -> list[dict[str, Any]]:
    """The measured cluster: one posting under seven publishers, each with its own id."""
    return [jsearch._normalize(jsearch_job(f"{prefix}-{i}", name)) for i, name in enumerate(NELNET_PUBLISHERS)]


# (posting, employer, title, city, state, remote, listings). Rows naming one
# posting are copies of it; rows naming different postings under one company,
# title and bucket are the false merges the description check must prevent.
_LISTINGS: tuple[tuple[str, str, str, str, str, bool, int], ...] = (
    ("nelnet", "Nelnet", "Remote Senior Software Engineer", "Lincoln", "NE", True, 7),
    ("nelnet", "Nelnet, Inc.", "Senior Software Engineer - Remote", "Lincoln", "NE", True, 2),
    ("jack-henry", "Jack Henry", "Senior Software Engineer", "Monett", "MO", True, 5),
    ("paycom", "Paycom", "Sr. Software Engineer", "Oklahoma City", "OK", False, 4),
    ("hy-vee", "Hy-Vee, Inc.", "Senior Software Engineer", "West Des Moines", "IA", False, 4),
    ("garmin-aviation", "Garmin", "Software Engineer III", "Olathe", "KS", False, 3),
    ("garmin-fitness", "Garmin", "Software Engineer III", "Olathe", "KS", False, 2),
    ("cerner-claims", "Cerner Corporation", "Senior Software Engineer (Remote)", "Kansas City", "MO", True, 3),
    ("cerner-records", "Cerner Corporation", "Senior Software Engineer (Remote)", "Kansas City", "MO", True, 2),
    ("usaa", "USAA", "Senior Software Engineer", "San Antonio", "TX", False, 3),
    ("dell-round-rock", "Dell Technologies", "Senior Software Engineer", "Round Rock", "TX", False, 2),
    ("dell-austin", "Dell Technologies", "Senior Software Engineer", "Austin", "TX", False, 2),
    ("jobot-fintech", "Jobot", "Senior Software Engineer", "", "", True, 2),
    ("jobot-health", "Jobot", "Senior Software Engineer", "", "", True, 2),
)


def realistic_inbox() -> tuple[list[dict[str, Any]], int]:
    """146 normalized JSearch postings, and how many distinct postings they are."""
    postings: list[dict[str, Any]] = []
    for n, (posting, employer, title, city, state, remote, listings) in enumerate(_LISTINGS):
        company = "nelnet" if posting == "nelnet" else "jobot" if employer == "Jobot" else "default"
        for i in range(listings):
            publisher = _PUBLISHERS[i % len(_PUBLISHERS)]
            postings.append(jsearch._normalize(jsearch_job(
                f"{posting}-{n}-{i}", publisher,
                employer_name=employer, job_title=title, job_city=city or None, job_state=state or None,
                job_is_remote=remote, job_description=f"Job via {publisher}. {job_text(posting, company)}",
            )))
    singles = 146 - len(postings)
    for i in range(singles):
        postings.append(jsearch._normalize(jsearch_job(
            f"single-{i}", _PUBLISHERS[i % len(_PUBLISHERS)], employer_name=f"Company {i}",
            job_title="Backend Engineer", job_is_remote=i % 2 == 0, job_description=job_text(f"single-{i}"),
        )))
    return postings, len({listing[0] for listing in _LISTINGS}) + singles

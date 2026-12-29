"""The JD text body the analysis prompt reads, composed from a URL extraction.

Split out of ``job_analysis_service`` (no-growth split).
"""
from __future__ import annotations

from app.services.extraction.jd_url_extractor import ExtractedJD
from app.services.text.html_text import html_to_text


def join_extracted_text(extracted: ExtractedJD) -> str:
    """Compose a single JD text body from ``ExtractedJD``.

    The analysis prompt only needs the JD CONTENT — title, summary,
    description body, and requirement bullets. Other extracted fields
    (company, location, salary range) are echoed back to the operator
    via the response's ``extracted`` field but are not part of the
    model's analysis input.
    """
    parts: list[str] = []
    if extracted.title:
        parts.append(f"Title: {extracted.title}")
    if extracted.company:
        parts.append(f"Company: {extracted.company}")
    if extracted.location:
        parts.append(f"Location: {extracted.location}")
    if extracted.summary:
        parts.append(f"Summary:\n{extracted.summary}")
    if extracted.description_html:
        parts.append(f"Description:\n{html_to_text(extracted.description_html, keep_line_breaks=True)}")
    if extracted.requirements_text:
        parts.append(f"Requirements:\n{extracted.requirements_text}")
    return "\n\n".join(parts).strip()

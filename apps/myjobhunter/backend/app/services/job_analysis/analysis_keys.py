"""Keys a job analysis is stored and sorted by: its idempotency fingerprint and its fit score."""
from __future__ import annotations

import hashlib


def compute_fingerprint(*, source_url: str | None, jd_text: str) -> str:
    """SHA-256 hex fingerprint for v2 idempotency.

    URL takes precedence — the same URL re-analyzed should produce the
    same fingerprint regardless of fetch-time HTML changes. JD text
    falls back to the trimmed first 256 chars.
    """
    material = (source_url or "").strip().lower()
    if not material:
        material = jd_text[:256].strip()
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def verdict_to_score(verdict: str) -> int:
    """Collapse a job-analysis verdict into a 0–100 integer sort key.

    Used by both the discovery inbox (ordering posted jobs by fit) and
    ``score_discovered_job()`` when writing back to a DiscoveredJob row in
    the same transaction.
    """
    return {
        "strong_fit": 90,
        "worth_considering": 70,
        "stretch": 40,
        "mismatch": 15,
    }.get(verdict, 50)

"""Reading the job posting's URL failed, so no analysis ran."""
from __future__ import annotations

from app.services.job_analysis.job_analysis_error import JobAnalysisError


class JobAnalysisUrlReadError(JobAnalysisError):
    """The posting could not be fetched or read, before any scoring call.

    The route maps it with ``ai_failure_http_exception`` (so 429, 502 or 503 by failure kind).
    A subclass so existing handlers still treat it as a ``JobAnalysisError``; the route
    hands the analysis charge back on it, since the analysis itself never started.
    """

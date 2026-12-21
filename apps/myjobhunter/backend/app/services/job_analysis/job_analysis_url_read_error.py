"""Reading the job posting's URL failed, so no analysis ran."""
from __future__ import annotations

from app.services.job_analysis.job_analysis_error import JobAnalysisError


class JobAnalysisUrlReadError(JobAnalysisError):
    """The posting could not be fetched or read (HTTP 502), before any scoring call.

    A subclass so existing handlers still treat it as a ``JobAnalysisError``; the route
    hands the analysis charge back on it, since the analysis itself never started.
    """

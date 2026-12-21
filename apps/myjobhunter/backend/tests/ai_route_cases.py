"""Every charged route and every refund path, as data shared by the quota, access-mode and refund tests."""
from __future__ import annotations

import uuid
from contextlib import ExitStack
from dataclasses import dataclass
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
from httpx import AsyncClient

from app.core.ai_quota_constants import AI_KIND_CONTEXT_TYPES, AiCallKind
from app.services.ai_usage import claude_call_tracker
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.application.jd_parsing_service import JdParseError
from app.services.company.research_already_running_error import ResearchAlreadyRunningError
from app.services.extraction.jd_ai_extraction_error import JDAiExtractionError
from app.services.integrations.tavily_service import TavilyNotConfiguredError
from app.services.job_analysis.job_analysis_error import JobAnalysisError
from app.services.job_analysis.job_analysis_fetch_auth_required_error import JobAnalysisFetchAuthRequiredError
from app.services.job_analysis.job_analysis_fetch_timeout_error import JobAnalysisFetchTimeoutError
from app.services.job_analysis.job_analysis_invalid_url_error import JobAnalysisInvalidUrlError
from app.services.job_analysis.job_analysis_url_read_error import JobAnalysisUrlReadError
from app.services.jobs.resume_validator import ResumeRejected
from app.services.people.invalid_person_field_error import InvalidPersonFieldError
from app.services.people.outreach_draft_error import OutreachDraftError
from app.services.resume_refinement.errors import (
    SessionNotActive,
    SessionNotFound,
    SourceJobNotFound,
    SourceJobNotReady,
)

_RESEARCH = "app.services.company.company_research_service"


@dataclass(frozen=True)
class QuotaRoute:
    id: str
    kind: AiCallKind
    path: str
    paid_call: str
    # An error from the paid call that happens AFTER Claude ran (the charge stands). None: no such
    # failure is easy to stage, so the route is only checked with the quota already spent.
    spent_error: Exception | None
    json: dict[str, Any] | None = None
    files: bool = False
    before: tuple[tuple[str, Any], ...] = ()
    # False for a route that is only storage: refused AI stores the file, never a 429 (see test_ai_features_mode).
    refuses: bool = True


PLAIN_PAGE_HTML = "<html><body><p>" + "Senior engineer role. " * 60 + "</p></body></html>"
UPLOAD = {"file": ("resume.pdf", b"%PDF-1.4 stub", "application/pdf")}

_SESSION = f"/resume-refinement/sessions/{uuid.uuid4()}"
ROUTES: list[QuotaRoute] = [
    QuotaRoute(
        "analyze", AiCallKind.ANALYZE, "/jobs/analyze",
        "app.services.job_analysis.job_analysis_service.analyze",
        JobAnalysisError("boom"), json={"jd_text": "Senior engineer. " * 10},
    ),
    QuotaRoute(
        "parse-jd", AiCallKind.PARSE_JD, "/applications/parse-jd",
        "app.api.applications.parse_jd", JdParseError("boom"), json={"jd_text": "Senior engineer. " * 10},
    ),
    QuotaRoute(
        "extract-from-url", AiCallKind.EXTRACT_FROM_URL, "/applications/extract-from-url",
        "app.services.extraction.jd_url_extractor.claude_fallback", JDAiExtractionError("boom"),
        json={"url": "https://boards.example.com/jobs/1"},
        # A page with no schema.org data and enough text, so the Claude fallback is reached.
        before=(("app.services.extraction.jd_url_extractor.fetch_html", PLAIN_PAGE_HTML),),
    ),
    QuotaRoute(
        "company-research", AiCallKind.COMPANY_RESEARCH, f"/companies/{uuid.uuid4()}/research",
        f"{_RESEARCH}.run_claimed_research", ValueError("boom"),
        before=(("app.services.company.company_research_precheck.precheck_run", True), (f"{_RESEARCH}.claim_run", object()), (f"{_RESEARCH}.release_run", None)),
    ),
    QuotaRoute(
        "outreach-draft", AiCallKind.OUTREACH_DRAFT, f"/people/{uuid.uuid4()}/draft",
        "app.services.people.outreach_draft_service.draft_message", OutreachDraftError(),
        json={"kind": "connection_note"},
    ),
    QuotaRoute(
        "resume-upload", AiCallKind.RESUME_UPLOAD, "/resumes",
        "app.api.resumes.create_upload", None, files=True, refuses=False,
    ),
    QuotaRoute(
        "refinement-start", AiCallKind.PREPARE, "/resume-refinement/sessions",
        "app.services.resume_refinement.session_service.start_session", None,
        json={"source_resume_job_id": str(uuid.uuid4())},
    ),
    QuotaRoute(
        "refinement-retry-preparation", AiCallKind.PREPARE, f"{_SESSION}/retry-preparation",
        "app.services.resume_refinement.session_service.retry_preparation", None,
    ),
]
ROUTE_BY_ID = {r.id: r for r in ROUTES}


async def post_to_route(client: AsyncClient, route: QuotaRoute) -> httpx.Response:
    if route.files:
        return await client.post(route.path, files=UPLOAD)
    return await client.post(route.path, json=route.json)


def claude_context_type(route: QuotaRoute) -> str:
    """The context type the route's Claude call logs under."""
    return sorted(AI_KIND_CONTEXT_TYPES[route.kind])[0]


def stub_route(
    route: QuotaRoute, stack: ExitStack, *, error: Exception | None = None, result: Any = None,
    claude_ran: bool = True, before: tuple[tuple[str, Any], ...] = (),
) -> AsyncMock:
    """Patch the route's paid call. ``claude_ran``: the call notes a Claude call first, as the real one does.

    ``before`` replaces entries of ``route.before`` with the same target.
    """
    overridden = dict(before)
    for target, value in route.before:
        stack.enter_context(patch(target, new=AsyncMock(return_value=overridden.pop(target, value))))
    for target, value in overridden.items():
        stack.enter_context(patch(target, new=AsyncMock(return_value=value)))

    async def paid_call(*_args: object, **_kwargs: object) -> Any:
        if claude_ran:
            claude_call_tracker.note_claude_call(claude_context_type(route))
        if error is not None:
            raise error
        return result

    mock = AsyncMock(side_effect=paid_call)
    stack.enter_context(patch(route.paid_call, new=mock))
    return mock


@dataclass(frozen=True)
class RefundCase:
    """A refusal on a charged route. ``before_claude_only``: it can only happen before the paid call."""

    id: str
    route_id: str
    result: Any = None
    error: Exception | None = None
    before: tuple[tuple[str, Any], ...] = ()
    before_claude_only: bool = False


_HTTP_REQUEST = httpx.Request("GET", "https://api.tavily.com/search")

# Every refund call site in the routes.
REFUND_CASES: list[RefundCase] = [
    RefundCase("analyze-invalid-url", "analyze", error=JobAnalysisInvalidUrlError("bad")),
    RefundCase("analyze-auth-required", "analyze", error=JobAnalysisFetchAuthRequiredError("walled")),
    RefundCase("analyze-fetch-timeout", "analyze", error=JobAnalysisFetchTimeoutError("slow")),
    RefundCase("analyze-url-unreadable", "analyze", error=JobAnalysisUrlReadError("unreadable")),
    RefundCase("analyze-fallback-refused", "analyze", error=AiQuotaExceeded(code="x", message="m", retry_after_seconds=1)),
    RefundCase("outreach-person-missing", "outreach-draft", result=None),
    RefundCase("outreach-invalid-field", "outreach-draft", error=InvalidPersonFieldError("application_id", "bad")),
    RefundCase("upload-rejected", "resume-upload", error=ResumeRejected("exceeds the size limit")),
    RefundCase("start-bad-source", "refinement-start", error=SourceJobNotFound("missing")),
    RefundCase("start-source-not-ready", "refinement-start", error=SourceJobNotReady("not ready")),
    RefundCase("retry-session-missing", "refinement-retry-preparation", error=SessionNotFound("missing")),
    RefundCase("retry-session-not-active", "refinement-retry-preparation", error=SessionNotActive("done")),
    RefundCase("research-company-gone-while-running", "company-research", result=None),
    RefundCase("research-already-running", "company-research", error=ResearchAlreadyRunningError()),
    RefundCase("research-tavily-not-configured", "company-research", error=TavilyNotConfiguredError("no key")),
    RefundCase(
        "research-tavily-http-error", "company-research",
        error=httpx.HTTPStatusError("bad", request=_HTTP_REQUEST, response=httpx.Response(500, request=_HTTP_REQUEST)),
    ),
    RefundCase("research-tavily-network-error", "company-research", error=httpx.ConnectError("down", request=_HTTP_REQUEST)),
    RefundCase("research-unexpected-error", "company-research", error=KeyError("x")),
    RefundCase(
        "research-claim-missing", "company-research",
        before=((f"{_RESEARCH}.claim_run", None),), before_claude_only=True,
    ),
]

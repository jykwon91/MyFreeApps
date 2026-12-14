"""Tests for GET /users/me/export (data export endpoint).

Covers:
- Returns the expected top-level keys for every user-owned MJH table
- User row is exported with the public fields, not the secrets
- Excludes hashed_password, totp_secret, totp_recovery_codes,
  job_board_credentials.encrypted_credentials
- Tenant-isolated — user A's export does not contain user B's rows
- Emits a ``DATA_EXPORTED`` auth event
- Unauthenticated request → 401
"""
import uuid
from datetime import datetime, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.auth import current_active_user
from app.db.session import get_db
from app.main import app
from app.models.application.application import Application
from app.models.application.application_event import ApplicationEvent
from app.models.application.document import Document
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_fetch import DiscoveryFetch
from app.models.discovery.discovery_source import DiscoverySource
from app.models.integration.job_board_credential import JobBoardCredential
from app.models.job_analysis.job_analysis import JobAnalysis
from app.models.people.linkedin_connection import LinkedInConnection
from app.models.people.person import Person
from app.models.resume_refinement.session import ResumeRefinementSession
from app.models.resume_refinement.turn import ResumeRefinementTurn
from app.models.profile.profile import Profile
from app.models.profile.skill import Skill
from app.models.system.auth_event import AuthEvent
from app.models.system.client_error_report import ClientErrorReport
from app.models.user.user import User


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


EXPECTED_TOP_LEVEL_KEYS: list[str] = [
    "exported_at",
    "user",
    "profiles",
    "work_history",
    "education",
    "skills",
    "screening_answers",
    "companies",
    "company_research",
    "research_sources",
    "applications",
    "application_events",
    "people",
    "linkedin_connections",
    "documents",
    "job_board_credentials",
    "resume_upload_jobs",
    "extraction_logs",
    "job_analyses",
    "discovery_sources",
    "discovery_fetches",
    "discovered_jobs",
    "resume_refinement_sessions",
    "resume_refinement_turns",
    "client_error_reports",
]


def _make_user(email: str | None = None) -> User:
    return User(
        id=uuid.uuid4(),
        email=email or f"export-{uuid.uuid4().hex[:10]}@example.com",
        hashed_password="$2b$12$fakehashfortestingonly1234",
        is_active=True,
        is_superuser=False,
        is_verified=True,
        totp_enabled=False,
        display_name="Export User",
    )


def _override_deps(user: User, db: AsyncSession) -> None:
    async def _override_get_db():
        yield db

    app.dependency_overrides[current_active_user] = lambda: user
    app.dependency_overrides[get_db] = _override_get_db


# ---------------------------------------------------------------------------
# GET /users/me/export — returns expected structure
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_returns_expected_top_level_keys(db: AsyncSession) -> None:
    user = _make_user()
    db.add(user)
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()

    for key in EXPECTED_TOP_LEVEL_KEYS:
        assert key in data, f"Missing top-level key: {key}"

    assert data["user"]["email"] == user.email
    assert data["user"]["id"] == str(user.id)


@pytest.mark.asyncio
async def test_export_returns_user_data(db: AsyncSession) -> None:
    user = _make_user()
    db.add(user)
    await db.flush()

    profile = Profile(user_id=user.id, summary="Backend engineer")
    db.add(profile)
    await db.flush()

    skill = Skill(user_id=user.id, profile_id=profile.id, name="python", years_experience=8)
    db.add(skill)

    company = Company(user_id=user.id, name="Acme Co", primary_domain="acme.com")
    db.add(company)
    await db.flush()

    application = Application(user_id=user.id, company_id=company.id, role_title="Senior Engineer")
    db.add(application)
    await db.flush()

    db.add(ApplicationEvent(
        user_id=user.id,
        application_id=application.id,
        event_type="applied",
        occurred_at=datetime.now(timezone.utc),
        source="manual",
    ))
    db.add(Person(
        company_id=company.id,
        user_id=user.id,
        application_id=application.id,
        name="Recruiter",
        role="recruiter",
    ))
    db.add(LinkedInConnection(
        user_id=user.id,
        first_name="Ada",
        last_name="Example",
        company_raw="Acme Co",
        company_key="acme",
        position="Engineer",
        imported_at=datetime.now(timezone.utc),
    ))
    db.add(Document(
        user_id=user.id,
        application_id=application.id,
        title="Cover letter",
        kind="cover_letter",
        file_path="/tmp/cover.pdf",
    ))
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()

    assert len(data["profiles"]) == 1
    assert data["profiles"][0]["summary"] == "Backend engineer"
    assert len(data["skills"]) == 1
    assert data["skills"][0]["name"] == "python"
    assert data["skills"][0]["years_experience"] == 8
    assert len(data["companies"]) == 1
    assert data["companies"][0]["name"] == "Acme Co"
    assert len(data["applications"]) == 1
    assert data["applications"][0]["role_title"] == "Senior Engineer"
    assert len(data["application_events"]) == 1
    assert len(data["people"]) == 1
    assert [c["company_raw"] for c in data["linkedin_connections"]] == ["Acme Co"]
    assert len(data["documents"]) == 1


# ---------------------------------------------------------------------------
# GET /users/me/export — excludes secrets
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_excludes_user_secrets(db: AsyncSession) -> None:
    user = _make_user()
    # Use the actual SQLAlchemy column names (the test previously set
    # `totp_secret_encrypted`, a non-existent attribute, so the assertion
    # was vacuously true — fixed alongside PR #618).
    user.totp_secret = "FAKE_ENCRYPTED_SECRET_BLOB"
    user.totp_recovery_codes = "FAKE_ENCRYPTED_RECOVERY_BLOB"
    db.add(user)
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    raw_body = response.text

    # Field names must not appear in the JSON payload.
    assert "hashed_password" not in raw_body
    assert "totp_secret" not in raw_body
    assert "totp_recovery_codes" not in raw_body
    # Field values must not appear either.
    assert "FAKE_ENCRYPTED_SECRET_BLOB" not in raw_body
    assert "FAKE_ENCRYPTED_RECOVERY_BLOB" not in raw_body
    assert "$2b$12$" not in raw_body


@pytest.mark.asyncio
async def test_export_excludes_job_board_encrypted_credentials(db: AsyncSession) -> None:
    user = _make_user()
    db.add(user)
    await db.flush()

    db.add(JobBoardCredential(
        user_id=user.id,
        board="linkedin",
        encrypted_credentials=b"super-secret-ciphertext",
        key_version=1,
    ))
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    raw_body = response.text

    assert len(data["job_board_credentials"]) == 1
    cred = data["job_board_credentials"][0]
    # Only the safe metadata fields are present.
    assert cred["board"] == "linkedin"
    assert "id" in cred
    # Sensitive fields explicitly absent.
    assert "encrypted_credentials" not in cred
    assert "key_version" not in cred
    # The ciphertext bytes never appear in the JSON.
    assert "super-secret-ciphertext" not in raw_body


# ---------------------------------------------------------------------------
# GET /users/me/export — tenant isolation
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_only_returns_own_data(db: AsyncSession) -> None:
    suffix = uuid.uuid4().hex[:8]
    user_a = _make_user(email=f"user-a-{suffix}@example.com")
    user_b = _make_user(email=f"user-b-{suffix}@example.com")
    db.add(user_a)
    db.add(user_b)
    await db.flush()

    company_b = Company(user_id=user_b.id, name="UserB Inc")
    db.add(company_b)
    await db.flush()

    db.add(Application(
        user_id=user_b.id,
        company_id=company_b.id,
        role_title="UserB-only role",
    ))
    await db.flush()

    _override_deps(user_a, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["user"]["id"] == str(user_a.id)
    assert data["companies"] == []
    assert data["applications"] == []


# ---------------------------------------------------------------------------
# GET /users/me/export — emits DATA_EXPORTED auth event
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_writes_data_exported_auth_event(db: AsyncSession) -> None:
    user = _make_user(email=f"audit-export-{uuid.uuid4().hex[:8]}@example.com")
    db.add(user)
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200

    # Read through a separate session: only a COMMITTED row is visible to it,
    # so this fails if the audit event is merely flushed on the request session.
    async with async_sessionmaker(db.bind)() as other:
        event_rows = (
            await other.execute(
                select(AuthEvent).where(
                    AuthEvent.user_id == user.id,
                    AuthEvent.event_type == "data.exported",
                )
            )
        ).scalars().all()
    assert len(event_rows) == 1
    assert event_rows[0].succeeded is True


@pytest.mark.asyncio
async def test_export_includes_analysis_discovery_and_refinement_data(db: AsyncSession) -> None:
    user = _make_user()
    db.add(user)
    await db.flush()

    analysis = JobAnalysis(
        user_id=user.id, jd_text="Build things", fingerprint="f" * 64,
        extracted={"title": "Engineer"}, verdict="strong_fit", verdict_summary="Good fit",
        dimensions=[], red_flags=["long hours"], green_flags=["remote"],
    )
    source = DiscoverySource(user_id=user.id, source="jsearch", name="Saved search", config={"q": "python"})
    db.add_all([analysis, source])
    await db.flush()
    fetch = DiscoveryFetch(
        user_id=user.id, discovery_source_id=source.id, source="jsearch",
        started_at=datetime.now(timezone.utc), status="success",
    )
    db.add(fetch)
    await db.flush()
    job = DiscoveredJob(
        user_id=user.id, source="jsearch", source_external_id="ext-1", title="Python Dev",
        company_name="Acme", fetch_id=fetch.id, embedding=[0.1] * 384, raw_payload={"secret": "x"},
    )
    session = ResumeRefinementSession(user_id=user.id, current_draft="My draft")
    db.add_all([job, session])
    await db.flush()
    db.add(ResumeRefinementTurn(session_id=session.id, turn_index=0, role="ai_proposal", proposed_text="Better"))
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    data = response.json()
    assert [a["verdict"] for a in data["job_analyses"]] == ["strong_fit"]
    assert [d["name"] for d in data["discovery_sources"]] == ["Saved search"]
    assert [f["discovery_source_id"] for f in data["discovery_fetches"]] == [str(source.id)]
    assert [j["title"] for j in data["discovered_jobs"]] == ["Python Dev"]
    assert "embedding" not in data["discovered_jobs"][0]
    assert "raw_payload" not in data["discovered_jobs"][0]
    assert [r["current_draft"] for r in data["resume_refinement_sessions"]] == ["My draft"]
    assert "proposal_cache" not in data["resume_refinement_sessions"][0]
    assert [t["proposed_text"] for t in data["resume_refinement_turns"]] == ["Better"]


@pytest.mark.asyncio
async def test_export_does_not_include_other_users_new_sections(db: AsyncSession) -> None:
    owner, other = _make_user(), _make_user()
    db.add_all([owner, other])
    await db.flush()
    db.add(DiscoverySource(user_id=other.id, source="jsearch", name="Theirs", config={}))
    await db.flush()

    _override_deps(owner, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.json()["discovery_sources"] == []


# ---------------------------------------------------------------------------
# GET /users/me/export — unauthenticated
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_unauthenticated_export_blocked() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/users/me/export")
    assert response.status_code == 401


# ---------------------------------------------------------------------------
# GET /users/me/export — JSON is well-formed and contains a Content-Disposition
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_response_is_attachment(db: AsyncSession) -> None:
    user = _make_user(email=f"attachment-{uuid.uuid4().hex[:8]}@example.com")
    db.add(user)
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    disposition = response.headers.get("content-disposition", "")
    assert "attachment" in disposition
    assert "myjobhunter-export-" in disposition
    assert disposition.endswith(".json")


# ---------------------------------------------------------------------------
# GET /users/me/export — previously dropped columns now appear with values
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_includes_previously_dropped_application_and_event_fields(db: AsyncSession) -> None:
    user = _make_user()
    db.add(user)
    await db.flush()

    company = Company(user_id=user.id, name="Acme Co", external_ref="co-ref", external_source="crunchbase")
    db.add(company)
    await db.flush()

    application = Application(
        user_id=user.id,
        company_id=company.id,
        role_title="Senior Engineer",
        jd_text="Full job description text",
        jd_parsed={"skills": ["python"]},
        external_ref="ext-123",
        external_source="greenhouse",
    )
    db.add(application)
    await db.flush()

    db.add(ApplicationEvent(
        user_id=user.id,
        application_id=application.id,
        event_type="interview_scheduled",
        occurred_at=datetime.now(timezone.utc),
        source="gmail",
        email_message_id="msg-abc",
        raw_payload={"subject": "Interview"},
        interview_details={"location": "Zoom"},
    ))
    await db.flush()

    _override_deps(user, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()

    exported_app = data["applications"][0]
    assert exported_app["jd_text"] == "Full job description text"
    assert exported_app["jd_parsed"] == {"skills": ["python"]}
    assert exported_app["external_ref"] == "ext-123"
    assert exported_app["external_source"] == "greenhouse"

    exported_event = data["application_events"][0]
    assert exported_event["email_message_id"] == "msg-abc"
    assert exported_event["raw_payload"] == {"subject": "Interview"}
    assert exported_event["interview_details"] == {"location": "Zoom"}

    assert data["companies"][0]["external_ref"] == "co-ref"
    assert data["companies"][0]["external_source"] == "crunchbase"


# ---------------------------------------------------------------------------
# Error reports the user's phone and browser sent
# ---------------------------------------------------------------------------


def _make_report(user_id: uuid.UUID | None, message: str) -> ClientErrorReport:
    return ClientErrorReport(
        id=uuid.uuid4(),
        user_id=user_id,
        platform="android",
        kind="handled",
        message=message,
        stack="at app.bundle:1:2",
        screen="/applications/[id]",
        error_code="upload_failed",
        tags={"device": "Pixel 9"},
    )


@pytest.mark.asyncio
async def test_export_holds_the_users_own_error_reports_without_their_stack(db: AsyncSession) -> None:
    owner, other = _make_user(), _make_user()
    db.add_all([owner, other])
    await db.flush()
    db.add_all([_make_report(owner.id, "mine"), _make_report(other.id, "theirs"), _make_report(None, "signed out")])
    await db.flush()

    _override_deps(owner, db)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/users/me/export")
    finally:
        app.dependency_overrides.clear()

    [report] = response.json()["client_error_reports"]
    assert report["message"] == "mine"
    assert report["user_id"] == str(owner.id)
    assert report["screen"] == "/applications/[id]"
    assert "stack" not in report

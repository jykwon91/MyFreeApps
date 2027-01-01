"""Drafting a LinkedIn message to a saved person with Claude.

The app only drafts and stores the text. Sending it is the user's own act.
No database connection is held while Claude runs.
"""
from __future__ import annotations

import logging
import uuid
from typing import Any

from platform_shared.extraction import ExtractionError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.enums import OutreachDraftKind
from app.db.session import unit_of_work
from app.models.people.person import Person
from app.repositories.application import application_repository
from app.repositories.company import company_repository
from app.repositories.discovery import discovery_repository
from app.repositories.people import person_repository
from app.repositories.profile import profile_repository, skill_repository, work_history_repository
from app.schemas.people.outreach_draft_request import OutreachDraftRequest
from app.schemas.people.outreach_draft_response import OutreachDraftResponse
from app.services.ai_usage.ai_budget import AiBudget
from app.services.extraction import claude_service
from app.services.extraction.prompts.outreach_draft_prompt import OUTREACH_DRAFT_PROMPT
from app.services.job_analysis.profile_snapshot import select_skills, select_work_history
from app.services.people import person_service
from app.services.people.invalid_person_field_error import InvalidPersonFieldError
from app.services.people.outreach_draft_content import (
    JOB_DESCRIPTION_MAX_CHARS,
    build_user_content,
    draft_limit,
    read_draft,
)
from app.services.people.outreach_draft_error import OutreachDraftError

logger = logging.getLogger(__name__)

# A reply that breaks a rule (too long, a link) is sent back once.
_ATTEMPTS = 2

_COLUMN_BY_KIND = {
    OutreachDraftKind.CONNECTION_NOTE: "connection_note",
    OutreachDraftKind.FOLLOW_UP: "follow_up_message",
}


async def draft_message(
    user_id: uuid.UUID, person_id: uuid.UUID, request: OutreachDraftRequest, *, budget: AiBudget,
) -> OutreachDraftResponse | None:
    """Draft and save a message. ``None`` when the person isn't the caller's.

    Raises:
        InvalidPersonFieldError: the named application or job isn't usable.
        OutreachDraftError: Claude failed, or twice broke the message's rules.
    """
    async with unit_of_work() as db:
        person = await person_repository.get_by_id(db, person_id, user_id)
        if person is None:
            return None
        user_content = build_user_content(
            kind=request.kind,
            recipient=_recipient(person),
            role=await _role(db, user_id, person, request),
            sender=await _sender(db, user_id),
        )

    text = await _ask_claude(user_id, person_id, request.kind, user_content, budget)

    async with unit_of_work() as db:
        # Locked like a PATCH, so the person returned is exactly what this write left.
        person = await person_repository.get_by_id(db, person_id, user_id, for_update=True)
        if person is None:
            return None
        person = await person_repository.update(db, person, {_COLUMN_BY_KIND[request.kind]: text})
        saved = await person_service.to_response(db, person)
    return OutreachDraftResponse(text=text, length=len(text), limit=draft_limit(request.kind), person=saved)


async def _ask_claude(
    user_id: uuid.UUID, person_id: uuid.UUID, kind: str, user_content: str, budget: AiBudget,
) -> str:
    content = user_content
    for _ in range(_ATTEMPTS):
        try:
            reply = await claude_service.call_claude(
                system_prompt=OUTREACH_DRAFT_PROMPT,
                user_content=content,
                context_type="outreach_draft",
                user_id=user_id,
                retry_policy=REQUEST_PATH_CLAUDE_RETRY,
                budget=budget,
                context_id=person_id,
            )
        except ExtractionError as exc:
            logger.warning(
                "Claude outreach draft failed: error_type=%s kind=%s status=%s",
                exc.error_type, exc.kind, exc.status,
            )
            raise OutreachDraftError(exc.kind) from exc
        except ValueError as exc:
            raise OutreachDraftError() from exc
        text, problem = read_draft(reply, kind)
        if text is not None:
            return text
        logger.warning("Claude outreach draft rejected: kind=%s problem=%s", kind, problem)
        content = f"{user_content}\n\nYour last reply was not used. {problem}"
    raise OutreachDraftError()


def _recipient(person: Person) -> dict[str, Any]:
    return {
        "name": person.name,
        "title": person.title,
        "relationship": person.role,
        "company": person.company.name,
        "why_note": person.notes,
    }


async def _sender(db: AsyncSession, user_id: uuid.UUID) -> dict[str, Any]:
    """What the sender can truthfully say. Salary and work authorisation stay out."""
    profile = await profile_repository.get_by_user_id(db, user_id)
    work_history = await work_history_repository.list_by_user(db, user_id)
    skills = await skill_repository.list_by_user(db, user_id)
    return {
        "summary": profile.summary if profile else None,
        "work_history": select_work_history(work_history),
        "skills": select_skills(skills),
    }


async def _role(
    db: AsyncSession, user_id: uuid.UUID, person: Person, request: OutreachDraftRequest,
) -> dict[str, Any] | None:
    if request.discovered_job_id is not None:
        job = await discovery_repository.get_discovered(db, request.discovered_job_id, user_id)
        if job is None or job.company_id not in (None, person.company_id):
            raise InvalidPersonFieldError("discovered_job_id", "Job not found at this company")
        return _role_fields(job.title, job.company_name, job.description)

    application_id = request.application_id or person.application_id
    if application_id is None:
        return None
    application = await application_repository.get_by_id(db, application_id, user_id)
    if application is None or application.company_id != person.company_id:
        if request.application_id is None:
            # The person's own application has been deleted: draft without a role.
            return None
        raise InvalidPersonFieldError("application_id", "Application not found at this company")
    company = await company_repository.get_by_id(db, application.company_id, user_id)
    return _role_fields(application.role_title, company.name if company else None, application.jd_text)


def _role_fields(title: str, company: str | None, description: str | None) -> dict[str, Any]:
    return {
        "title": title,
        "company": company,
        "description": (description or "")[:JOB_DESCRIPTION_MAX_CHARS] or None,
    }

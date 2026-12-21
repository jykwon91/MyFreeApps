"""Promote a JobAnalysis into the applications kanban.

Handles the ``apply_to_application`` flow: given a stored
:class:`~app.models.job_analysis.job_analysis.JobAnalysis` row, create a
corresponding :class:`~app.models.application.application.Application` row
(and an initial ``applied`` event), link the two rows, and commit.

Design notes
============

- Idempotent: if ``analysis.applied_application_id`` is already set and the
  referenced application still exists, return it without creating a duplicate.
- Company lookup goes through ``company_service.find_or_create_by_name`` (shared
  with the discovery promote path): case-insensitive, trimmed name match,
  create if missing.
- Salary / remote-type normalisation helpers are imported from the sibling
  ``job_analysis_service`` module (the shared canonical source) to avoid
  duplicating those small utilities.

Tenant isolation
================
``user_id`` is threaded through every repository call. The repository layer
also filters by ``user_id`` (defense in depth).
"""
from __future__ import annotations

import uuid

from app.core.discovery_placeholders import PLACEHOLDER_COMPANY, PLACEHOLDER_TITLE
from app.db.session import unit_of_work
from app.models.application.application import Application
from app.repositories.application import application_repository
from app.repositories.job_analysis import job_analysis_repository
from app.services.application.applied_application_creator import create_applied_application
from app.services.company import company_service
from app.services.job_analysis._job_analysis_utils import (
    _map_salary_period,
    _safe_float,
    _safe_remote_type,
)


async def apply_to_application(
    user_id: uuid.UUID,
    analysis_id: uuid.UUID,
) -> Application | None:
    """Create an Application from a stored analysis.

    Looks up or creates the Company by name, creates the Application
    with the extracted role title + salary + location + remote_type fields, logs an initial
    ``applied`` event and sets ``analysis.applied_application_id``, all in
    one ``unit_of_work``.

    Returns ``None`` if the analysis doesn't exist or belongs to
    another user. Returns the created Application otherwise.

    The row is locked (``FOR UPDATE``) so concurrent Apply requests serialize.

    Idempotency: if ``analysis.applied_application_id`` is already set,
    returns the existing application without creating a duplicate.
    """
    async with unit_of_work() as db:
        analysis = await job_analysis_repository.get_by_id(
            db, analysis_id, user_id, for_update=True,
        )
        if analysis is None:
            return None

        if analysis.applied_application_id is not None:
            existing = await application_repository.get_by_id(
                db, analysis.applied_application_id, user_id,
            )
            if existing is not None:
                return existing
            # The previous link points at a deleted/missing app — fall
            # through and create a fresh one.

        extracted = analysis.extracted or {}
        company_name = (extracted.get("company") or PLACEHOLDER_COMPANY).strip() or PLACEHOLDER_COMPANY
        role_title = (extracted.get("title") or PLACEHOLDER_TITLE).strip() or PLACEHOLDER_TITLE

        company = await company_service.find_or_create_by_name(db, user_id, company_name)

        application = Application(
            user_id=user_id,
            company_id=company.id,
            role_title=role_title[:200],
            url=analysis.source_url,
            jd_text=analysis.jd_text,
            location=(extracted.get("location") or None),
            remote_type=_safe_remote_type(extracted.get("remote_type")),
            posted_salary_min=_safe_float(extracted.get("posted_salary_min")),
            posted_salary_max=_safe_float(extracted.get("posted_salary_max")),
            posted_salary_currency=(
                (extracted.get("posted_salary_currency") or "USD")[:3].upper()
            ),
            posted_salary_period=_map_salary_period(extracted.get("posted_salary_period")),
            notes=(analysis.verdict_summary or None),
        )
        application = await create_applied_application(db, application, event_source="system")

        await job_analysis_repository.update(
            db, analysis, {"applied_application_id": application.id},
        )
    return application


"""Resume-refinement session builders shared by the proposal-cache, quota and access-mode tests."""
from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any
from unittest.mock import AsyncMock, patch

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.resume_refinement.session import ResumeRefinementSession
from app.repositories.resume_refinement import session_repo

FIRST = "Led a team. Built the billing API."
NESTED = "Built the billing API."  # a substring of FIRST
SECOND = "Wrote docs."
THIRD = "Ran on-call."
DRAFT = f"## Experience\n- {FIRST}\n- {SECOND}\n- {THIRD}"


def target(section: str, current_text: str) -> dict[str, Any]:
    return {
        "section": section,
        "current_text": current_text,
        "improvement_type": "tighten_phrasing",
        "severity": "medium",
        "notes": None,
    }


def fresh_rewrite(**overrides: Any) -> dict[str, Any]:
    """Same keys as the real ``rewrite_service.run_rewrite`` return."""
    return {
        "kind": "proposal",
        "rewritten_text": "freshly generated",
        "rationale": "fresh rationale",
        "question": None,
        "hallucination_flagged": [],
        "input_tokens": 100,
        "output_tokens": 50,
        "cost_usd": Decimal("0.001"),
        **overrides,
    }


async def make_session(
    db: AsyncSession,
    user_id: uuid.UUID,
    targets: list[dict[str, Any]],
    *,
    draft: str = DRAFT,
    pending: str = "pending for first target",
) -> ResumeRefinementSession:
    session = await session_repo.create(
        db, user_id=user_id, source_resume_job_id=None, initial_draft=draft,
    )
    session.improvement_targets = targets
    session.pending_target_section = targets[0]["section"]
    session.pending_proposal = pending
    await db.commit()
    await db.refresh(session)
    return session


async def cache(
    db: AsyncSession,
    session: ResumeRefinementSession,
    index: int,
    *,
    proposal: str | None = "cached proposal",
    clarifying_question: str | None = None,
    guard_flagged: list[str] | None = None,
    section: str | None = None,
    context_marker: int = -1,
) -> ResumeRefinementSession:
    target = session.improvement_targets[index]
    return await session_repo.cache_proposal(
        db,
        session,
        target_index=index,
        target_section=section or target["section"],
        target_text=target["current_text"],
        context_marker=context_marker,
        proposal=proposal,
        rationale="cached rationale" if proposal else None,
        clarifying_question=clarifying_question,
        guard_flagged=guard_flagged,
        flagged_proposal="held proposal" if guard_flagged else None,
    )


async def setup(
    db: AsyncSession,
    user_factory: Any,
    targets: list[dict[str, Any]],
    **cached: Any,
) -> tuple[uuid.UUID, ResumeRefinementSession]:
    """Session with ``targets``; every index in 1.. gets a cache entry
    (``cached`` overrides apply to all of them)."""
    user_id = uuid.UUID((await user_factory())["id"])
    session = await make_session(db, user_id, targets)
    for index in range(1, len(targets)):
        session = await cache(db, session, index, **cached)
    return user_id, session


def two_targets() -> list[dict[str, Any]]:
    return [target("exp", FIRST), target("docs", SECOND)]


def patch_rewrite(mock: AsyncMock) -> Any:
    return patch(
        "app.services.resume_refinement.session_helpers.rewrite_service.run_rewrite",
        new=mock,
    )

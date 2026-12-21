"""The last step of a user's refinement action: generate the next proposal, or say why not."""
from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.models.resume_refinement.session import ResumeRefinementSession
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.ai_usage.ai_refusal import AiRefusal
from app.services.resume_refinement import session_helpers


async def answer_turn(
    db: AsyncSession,
    session: ResumeRefinementSession,
    *,
    user_id: uuid.UUID,
    hint: str | None,
    use_cache: bool,
) -> ResumeRefinementSession:
    """Generate the next proposal after a user's action and return the session with its turns.

    The action is already saved, so a spent daily cap must not fail the request: it comes back
    as ``ai_refusal`` on the session (HTTP 200) and the next suggestion waits for a retry.
    """
    refusal: AiRefusal | None = None
    try:
        session = await session_helpers._generate_next_proposal(
            db, session, user_id=user_id, hint=hint, use_cache=use_cache,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, charge_quota=True,
        )
    except AiQuotaExceeded as exc:
        refusal = AiRefusal(exc.code, exc.message, exc.retry_after_seconds)
    answered = await session_helpers._with_turns(db, session)
    # A transient attribute for the response schema; it is never persisted.
    answered.ai_refusal = refusal  # type: ignore[attr-defined]
    return answered

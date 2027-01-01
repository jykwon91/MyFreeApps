"""A preparation retry re-runs the prefetch only for targets with no still-valid cached proposal.

One PREPARE charge covers the worker's automatic retries (up to five attempts). The prefetch used to
rewrite every target on every attempt, so a session that failed late paid for each target up to five
times. These run the real service and repositories against the test database and mock only
``run_rewrite``.
"""
from __future__ import annotations

import uuid
from typing import Any
from unittest.mock import AsyncMock

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import BackgroundAiJob
from app.services.resume_refinement import session_helpers
from tests.ai_budget_fixtures import allowance_for
from tests.refinement_session_support import (
    THIRD,
    cache,
    fresh_rewrite,
    make_session,
    patch_rewrite,
    target,
    two_targets,
)


def _three_targets() -> list[dict[str, Any]]:
    return [*two_targets(), target("oncall", THIRD)]


async def _prefetch(db: AsyncSession, session: Any, user_id: uuid.UUID) -> Any:
    return await session_helpers._prefetch_all_proposals(
        db, session, user_id=user_id, allowance=allowance_for(user_id, BackgroundAiJob.REFINEMENT_PREPARE),
    )


async def test_a_retry_rewrites_only_the_targets_the_last_attempt_left_uncached(
    db: AsyncSession, user_factory: Any,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    session = await make_session(db, user_id, _three_targets())

    async def first_attempt(**kwargs: Any) -> dict[str, Any]:
        if kwargs["target"]["current_text"] == THIRD:
            raise RuntimeError("Claude failed on this target")
        return fresh_rewrite()

    with patch_rewrite(AsyncMock(side_effect=first_attempt)):
        session = await _prefetch(db, session, user_id)
    assert sorted(session.proposal_cache) == ["0", "1"]

    retry = AsyncMock(return_value=fresh_rewrite())
    with patch_rewrite(retry):
        session = await _prefetch(db, session, user_id)
    assert [c.kwargs["target"]["current_text"] for c in retry.await_args_list] == [THIRD]
    assert sorted(session.proposal_cache) == ["0", "1", "2"]


async def test_a_retry_with_every_target_cached_makes_no_claude_call(
    db: AsyncSession, user_factory: Any,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    session = await make_session(db, user_id, two_targets())
    for index in (0, 1):
        session = await cache(db, session, index)

    rewrite = AsyncMock(return_value=fresh_rewrite())
    with patch_rewrite(rewrite):
        session = await _prefetch(db, session, user_id)
    rewrite.assert_not_awaited()
    assert session.proposal_cache["0"]["proposal"] == "cached proposal"


async def test_a_cached_entry_no_longer_valid_is_rewritten(db: AsyncSession, user_factory: Any) -> None:
    """An entry generated against other text is stale: the retry rewrites that target, keeps the rest."""
    user_id = uuid.UUID((await user_factory())["id"])
    session = await make_session(db, user_id, two_targets())
    session = await cache(db, session, 0)
    session = await cache(db, session, 1)
    session.proposal_cache = {**session.proposal_cache, "1": {**session.proposal_cache["1"], "target_text": "other"}}
    await db.commit()

    rewrite = AsyncMock(return_value=fresh_rewrite(rewritten_text="regenerated"))
    with patch_rewrite(rewrite):
        session = await _prefetch(db, session, user_id)
    assert rewrite.await_count == 1
    assert rewrite.await_args.kwargs["target"]["current_text"] == two_targets()[1]["current_text"]
    assert session.proposal_cache["0"]["proposal"] == "cached proposal"

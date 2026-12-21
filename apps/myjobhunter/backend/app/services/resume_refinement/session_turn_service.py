"""Session turn / mutation entry points for the resume-refinement loop.

Public entry points (called from ``app.api.resume_refinement``):

- ``accept_pending`` — user accepts the AI proposal as-is.
- ``accept_flagged`` — user applies a guard-held proposal after explicitly
  confirming the flagged facts are accurate ("Use it anyway").
- ``accept_custom`` — user supplies their own text instead.
- ``request_alternative`` — regenerate the proposal for the same target.
- ``skip_target`` — move to the next target without modifying.
- ``navigate`` — move the iteration cursor without consuming the active proposal.
- ``create_target_from_line`` — user clicked a draft line: jump to the
  matching target if one exists, otherwise insert a user-origin target
  after the cursor and generate a proposal for it.

Each "advance" entry point has the same shape:
0. Refuse (``SuggestionChanged``) when the client says it was showing a
   suggestion the session has since moved past (accept, accept-flagged,
   custom, alternative and skip take ``seen_target_index`` /
   ``seen_turn_count``). Every entry point here loads the session row
   locked, so two writes in flight at once serialize: the second waits,
   then sees the position the first wrote and is refused.
1. Apply the user's resolution to the draft (or skip).
2. Bump ``target_index`` (except for ``request_alternative``).
3. Append a turn row recording what just happened. Steps 1-3 are staged
   and land in one commit, which releases the lock before step 4.
4. Generate the NEXT proposal (or mark complete if no targets remain).
5. Return the refreshed session.
"""
from __future__ import annotations

import re
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.models.resume_refinement.session import ResumeRefinementSession
from app.repositories.resume_refinement import (
    session_repo,
    session_target_repo,
    turn_repo,
)
from app.services.resume_refinement.errors import (
    NoMoreTargets,
    NoPendingProposal,
)
from app.services.resume_refinement.seen_suggestion_check import (
    ensure_seen_suggestion_is_current,
)
from app.services.resume_refinement.session_helpers import (
    _apply_rewrite,
    _current_target,
    _generate_next_proposal,
    _load_active,
    _load_usable_cached_entry,
    _with_turns,
)


async def accept_pending(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    seen_target_index: int | None = None,
    seen_turn_count: int | None = None,
) -> ResumeRefinementSession:
    """Apply ``pending_proposal`` to the draft, advance, and queue the next."""
    session = await _load_active(db, session_id, user_id, for_update=True)
    ensure_seen_suggestion_is_current(
        session,
        seen_target_index=seen_target_index,
        seen_turn_count=seen_turn_count,
    )
    if not session.pending_proposal:
        raise NoPendingProposal(
            "No pending AI proposal to accept. Request a new one or skip."
        )

    target = _current_target(session)
    new_draft = _apply_rewrite(
        session.current_draft,
        target_current_text=target["current_text"] if target else "",
        new_text=session.pending_proposal,
    )
    accepted_text = session.pending_proposal
    target_section = session.pending_target_section

    session = await session_repo.apply_user_resolution(
        db, session, new_draft=new_draft, advance_target=True, commit=False,
    )
    await turn_repo.append(
        db,
        session_id=session.id,
        turn_index=session.turn_count,
        role="user_accept",
        target_section=target_section,
        proposed_text=accepted_text,
        draft_after=new_draft,
        commit=False,
    )
    session = await session_repo.commit_staged(db, session)

    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=None, use_cache=True,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)


async def accept_flagged(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    seen_target_index: int | None = None,
    seen_turn_count: int | None = None,
) -> ResumeRefinementSession:
    """Apply a guard-held proposal after explicit user confirmation.

    The "Use it anyway — I confirm this is accurate" escape from the
    clarify loop: the flagged phrases become session-level confirmed
    facts (so they never re-flag), and the held proposal is applied to
    the draft exactly like a normal accept.
    """
    session = await _load_active(db, session_id, user_id, for_update=True)
    ensure_seen_suggestion_is_current(
        session,
        seen_target_index=seen_target_index,
        seen_turn_count=seen_turn_count,
    )
    if not session.pending_flagged_proposal:
        raise NoPendingProposal(
            "No guard-held proposal to apply. Request a new suggestion instead."
        )

    flagged_facts = list(session.pending_guard_flagged or [])
    target = _current_target(session)
    new_draft = _apply_rewrite(
        session.current_draft,
        target_current_text=target["current_text"] if target else "",
        new_text=session.pending_flagged_proposal,
    )
    accepted_text = session.pending_flagged_proposal
    target_section = session.pending_target_section

    session = await session_repo.apply_user_resolution(
        db, session, new_draft=new_draft, advance_target=True, commit=False,
    )
    if flagged_facts:
        session = await session_repo.add_confirmed_facts(
            db, session, facts=flagged_facts, commit=False,
        )
    await turn_repo.append(
        db,
        session_id=session.id,
        turn_index=session.turn_count,
        role="user_accept_flagged",
        target_section=target_section,
        proposed_text=accepted_text,
        draft_after=new_draft,
        commit=False,
    )
    session = await session_repo.commit_staged(db, session)

    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=None, use_cache=True,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)


async def accept_custom(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    user_text: str,
    seen_target_index: int | None = None,
    seen_turn_count: int | None = None,
) -> ResumeRefinementSession:
    """Apply user-supplied text instead of the pending AI proposal."""
    session = await _load_active(db, session_id, user_id, for_update=True)
    ensure_seen_suggestion_is_current(
        session,
        seen_target_index=seen_target_index,
        seen_turn_count=seen_turn_count,
    )
    target = _current_target(session)
    if target is None:
        raise NoMoreTargets()

    new_draft = _apply_rewrite(
        session.current_draft,
        target_current_text=target["current_text"],
        new_text=user_text,
    )
    target_section = session.pending_target_section or target.get("section")

    session = await session_repo.apply_user_resolution(
        db, session, new_draft=new_draft, advance_target=True, commit=False,
    )
    await turn_repo.append(
        db,
        session_id=session.id,
        turn_index=session.turn_count,
        role="user_custom",
        target_section=target_section,
        user_text=user_text,
        draft_after=new_draft,
        commit=False,
    )
    session = await session_repo.commit_staged(db, session)

    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=None, use_cache=True,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)


async def request_alternative(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    hint: str | None,
    seen_target_index: int | None = None,
    seen_turn_count: int | None = None,
) -> ResumeRefinementSession:
    """Regenerate the proposal for the same target without advancing."""
    session = await _load_active(db, session_id, user_id, for_update=True)
    ensure_seen_suggestion_is_current(
        session,
        seen_target_index=seen_target_index,
        seen_turn_count=seen_turn_count,
    )
    target = _current_target(session)
    if target is None:
        raise NoMoreTargets()

    # When the pending clarify was guard-generated and the user typed an
    # answer, record the flagged phrases as session-level confirmed
    # facts BEFORE regenerating. The regenerated proposal is checked
    # against the allowlist, so "yes, that's correct" actually unblocks
    # — previously the same phrase re-flagged against the unchanged
    # source and the identical question returned forever.
    flagged_facts = list(session.pending_guard_flagged or [])
    if hint and hint.strip() and flagged_facts:
        session = await session_repo.add_confirmed_facts(
            db, session, facts=flagged_facts, commit=False,
        )

    await turn_repo.append(
        db,
        session_id=session.id,
        turn_index=session.turn_count,
        role="user_request_alternative",
        target_section=target.get("section"),
        user_text=hint,
        commit=False,
    )
    session = await session_repo.bump_turn_count(db, session, commit=False)

    # Drop the cached proposal so this regeneration's output replaces
    # the stale one. Without invalidation, a future navigate-back to
    # this target would surface the OLD proposal even though the
    # operator explicitly asked for a fresh take.
    session = await session_repo.invalidate_cached_proposal(
        db, session, target_index=session.target_index, commit=False,
    )
    # One commit for all of it, which releases the row lock before the Claude call.
    session = await session_repo.commit_staged(db, session)

    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=hint, use_cache=False,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)


async def skip_target(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    seen_target_index: int | None = None,
    seen_turn_count: int | None = None,
) -> ResumeRefinementSession:
    """Skip the current target without modifying the draft."""
    session = await _load_active(db, session_id, user_id, for_update=True)
    ensure_seen_suggestion_is_current(
        session,
        seen_target_index=seen_target_index,
        seen_turn_count=seen_turn_count,
    )
    target = _current_target(session)
    target_section = session.pending_target_section or (
        target.get("section") if target else None
    )

    session = await session_repo.apply_user_resolution(
        db, session, new_draft=session.current_draft, advance_target=True, commit=False,
    )
    await turn_repo.append(
        db,
        session_id=session.id,
        turn_index=session.turn_count,
        role="user_skip",
        target_section=target_section,
        draft_after=session.current_draft,
        commit=False,
    )
    session = await session_repo.commit_staged(db, session)

    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=None, use_cache=True,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)


async def navigate(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    direction: str,
) -> ResumeRefinementSession:
    """Move the iteration cursor without consuming the active proposal.

    Lets the operator browse suggestions before committing to act on
    them. ``direction`` is ``"next"`` or ``"prev"`` — bounds-checked
    against ``len(improvement_targets)``. The previous pending
    proposal (if any) is cleared because it belonged to the previous
    target; a fresh proposal is generated for the new target.

    Raises:
        SessionNotFound / SessionNotActive: standard load failures.
        ValueError: ``direction`` is not "next" / "prev", OR the move
            would step out of bounds.

    Loads the session row locked, like the answers, so a move and an
    answer in flight at once run one after the other. Moving commits,
    which releases the lock before any Claude call.
    """
    session = await _load_active(db, session_id, user_id, for_update=True)
    targets = session.improvement_targets or []
    if not targets:
        raise NoMoreTargets()

    if direction == "next":
        delta = 1
    elif direction == "prev":
        delta = -1
    else:
        raise ValueError(f"direction must be 'next' or 'prev', got {direction!r}")

    new_index = session.target_index + delta
    if new_index < 0:
        raise ValueError("Already at the first suggestion.")
    if new_index >= len(targets):
        raise ValueError("Already at the last suggestion.")

    session = await session_repo.set_target_index(db, session, new_index=new_index)

    # Cache hit: hydrate the pending_* fields from the previously
    # generated proposal for this target. No Anthropic round-trip,
    # so navigation is instant. The operator can still force a
    # regeneration via ``request_alternative`` ("Another option").
    # Only a still-valid entry is served: one generated before the user's
    # later edits would apply against text that has since changed.
    if await _load_usable_cached_entry(db, session) is not None:
        cached = await session_repo.hydrate_pending_from_cache(
            db, session, target_index=new_index,
        )
        if cached is not None:
            return await _with_turns(db, cached)

    # Cache miss or stale entry: generate. ``_generate_next_proposal``
    # writes the result back to the cache for future navigations.
    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=None, use_cache=False,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)


# Markdown decoration stripped before comparing a clicked line against
# stored target text — mirrors the frontend's plainText() normalization.
_MD_DECORATION = re.compile(r"\*\*|\*")


def _normalize_line(text: str) -> str:
    return _MD_DECORATION.sub("", text).strip()


async def create_target_from_line(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    current_text: str,
    section: str,
) -> ResumeRefinementSession:
    """Create (or jump to) an improvement target from a clicked draft line.

    Dedup first: if the line matches an existing target's ``current_text``
    (markdown decoration stripped), jump to that target instead of
    duplicating — re-clicking a previously-skipped line is a legitimate
    "let me reconsider" gesture and should surface its cached proposal.

    Otherwise a user-origin target is inserted immediately AFTER the
    cursor (not appended) so the progress bar's "resolved" count stays
    accurate, the cursor moves to it, and a proposal is generated
    on-demand (user targets are never prefetched).

    Loads the session row locked, like the answers; the turn row and the
    new target land in one commit, which releases it before any Claude call.
    """
    session = await _load_active(db, session_id, user_id, for_update=True)
    normalized = _normalize_line(current_text)
    if not normalized:
        raise ValueError("The selected line is empty.")

    targets = session.improvement_targets or []
    for idx, existing in enumerate(targets):
        if _normalize_line(str(existing.get("current_text") or "")) != normalized:
            continue
        if idx == session.target_index:
            # Already the active target — nothing to do.
            return await _with_turns(db, session)
        session = await session_repo.set_target_index(db, session, new_index=idx)
        if await _load_usable_cached_entry(db, session) is not None:
            cached = await session_repo.hydrate_pending_from_cache(
                db, session, target_index=idx,
            )
            if cached is not None:
                return await _with_turns(db, cached)
        session = await _generate_next_proposal(
            db, session, user_id=user_id, hint=None, use_cache=False,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY,
            charge_quota=True,
        )
        return await _with_turns(db, session)

    new_target = {
        "section": section.strip() or "Your selection",
        # Raw line text — must remain a verbatim substring of the draft
        # so _apply_rewrite's replace still matches on accept.
        "current_text": current_text.strip(),
        "improvement_type": "other",
        "severity": "low",
        "notes": None,
        "origin": "user",
    }
    insert_at = min(session.target_index + 1, len(targets))

    await turn_repo.append(
        db,
        session_id=session.id,
        turn_index=session.turn_count,
        role="user_created_target",
        target_section=new_target["section"],
        user_text=normalized,
        commit=False,
    )
    session = await session_target_repo.insert_target_at(
        db, session, target=new_target, insert_at=insert_at,
    )

    session = await _generate_next_proposal(
        db, session, user_id=user_id, hint=None, use_cache=False,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        charge_quota=True,
    )
    return await _with_turns(db, session)

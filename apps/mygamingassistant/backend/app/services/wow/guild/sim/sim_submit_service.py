"""Store one member's sim results, as posted by the runner.

Posting the same results again changes nothing. Results are only stored for the
sheet the member wears now, and any member's stored results for an older sheet
are dropped on the way.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.wow_sim_results import (
    SIM_GUILD_NOT_FOUND,
    SIM_MEMBER_NOT_FOUND,
    SIM_STALE_SHEET,
    SIM_UNKNOWN_CACHE_KEY,
)
from app.db.session import unit_of_work
from app.models.wow.sim_baseline import WowSimBaseline
from app.models.wow.sim_result import WowSimResult
from app.repositories.wow import guild_repo, sim_baseline_repo, sim_result_repo
from app.schemas.wow.sim_results.sim_member_submission import SimMemberSubmission
from app.schemas.wow.sim_results.sim_plan_submission import SimPlanSubmission
from app.schemas.wow.sim_results.sim_result_submission import SimResultSubmission
from app.schemas.wow.sim_results.sim_submission_response import SimSubmissionResponse
from app.services.wow.guild.sim import current_members
from app.services.wow.guild.sim.sim_result_mapper import apply_baseline, apply_result
from app.services.wow.guild.sim.sim_submission_error import SimSubmissionError

# What one result is of: focus, slot, kind, item id or enchanting recipe's spell id.
_Candidate = tuple[str, str, str, int]


async def submit(slug: str, submission: SimMemberSubmission) -> SimSubmissionResponse:
    """Raises ``SimSubmissionError``; everything is checked before anything is written."""
    async with unit_of_work() as db:
        guild = await guild_repo.get_by_slug(db, slug)
        if guild is None or guild.gone_at is not None:
            raise SimSubmissionError(SIM_GUILD_NOT_FOUND)
        # One post at a time, so two runs can't insert the same row.
        await sim_baseline_repo.lock_guild(db, guild.id)
        current = await current_members.load(db, guild.id)
        member = current.simulatable.get(submission.slug)
        if member is None:
            raise SimSubmissionError(SIM_MEMBER_NOT_FOUND)
        if member.sheet_hash != submission.sheet_hash:
            raise SimSubmissionError(SIM_STALE_SHEET)

        baseline = await sim_baseline_repo.get_for_character(db, member.character_id)
        # A row from another guild or an older sheet is replaced, not built on.
        usable = baseline is not None and (baseline.guild_id, baseline.sheet_hash) == (guild.id, member.sheet_hash)
        rows = await sim_result_repo.for_baselines(db, [baseline.id]) if baseline is not None else []
        stored = {_candidate_of(row): row for row in rows} if usable else {}
        if submission.plan is not None:
            _check_cache_keys(submission.plan, baseline if usable else None, stored)

        stale_members = await _drop_stale(db, guild.id, current)
        if baseline is not None and (submission.plan is None or not usable):
            await sim_baseline_repo.delete_ids(db, [baseline.id])
        if submission.plan is None:
            return SimSubmissionResponse(computed=0, unchanged=0, removed=len(rows), stale_members=stale_members)

        if not usable:
            baseline = WowSimBaseline(guild_id=guild.id, character_id=member.character_id)
        computed, removed = await _store(db, baseline, submission.plan, member.sheet_hash, stored)
        return SimSubmissionResponse(
            computed=computed, unchanged=len(submission.plan.results) - computed, removed=removed,
            stale_members=stale_members,
        )


def _candidate_of(result: WowSimResult | SimResultSubmission) -> _Candidate:
    return result.focus, result.slot, result.kind, result.candidate_id


def _check_cache_keys(
    plan: SimPlanSubmission, baseline: WowSimBaseline | None, stored: dict[_Candidate, WowSimResult],
) -> None:
    """Anything posted without numbers must already be stored under the same key."""
    if plan.baseline.metrics is None and (baseline is None or baseline.cache_key != plan.baseline.cache_key):
        raise SimSubmissionError(SIM_UNKNOWN_CACHE_KEY)
    for result in plan.results:
        if result.outcome is not None:
            continue
        row = stored.get(_candidate_of(result))
        if row is None or row.cache_key != result.cache_key:
            raise SimSubmissionError(SIM_UNKNOWN_CACHE_KEY)


async def _drop_stale(db: AsyncSession, guild_id: uuid.UUID, current: current_members.CurrentMembers) -> int:
    hashes = {member.character_id: member.sheet_hash for member in current.simulatable.values()}
    stale = [
        baseline.id
        for baseline in await sim_baseline_repo.for_guild(db, guild_id)
        if hashes.get(baseline.character_id) != baseline.sheet_hash
    ]
    await sim_baseline_repo.delete_ids(db, stale)
    return len(stale)


async def _store(
    db: AsyncSession,
    baseline: WowSimBaseline,
    plan: SimPlanSubmission,
    sheet_hash: str,
    stored: dict[_Candidate, WowSimResult],
) -> tuple[int, int]:
    """Returns how many results got new numbers and how many were removed."""
    now = datetime.now(timezone.utc)
    is_new = baseline.cache_key is None
    apply_baseline(baseline, plan, sheet_hash, now)
    if is_new:
        await sim_baseline_repo.add(db, baseline)

    left = dict(stored)
    computed = 0
    for result in plan.results:
        row = left.pop(_candidate_of(result), None)
        if row is None:
            row = WowSimResult(
                baseline_id=baseline.id, focus=result.focus, slot=result.slot, kind=result.kind,
                candidate_id=result.candidate_id,
            )
            sim_result_repo.add(db, row)
        computed += result.outcome is not None
        apply_result(row, result, now)

    await sim_result_repo.delete_ids(db, [row.id for row in left.values()])
    return computed, len(left)

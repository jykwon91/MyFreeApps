"""Posted sim results to rows, and rows to what the guild reads."""
from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime

from app.core.wow_sim_results import SIM_RESIST_SCHOOLS, SIM_VERDICTS
from app.models.wow.sim_baseline import WowSimBaseline
from app.models.wow.sim_result import WowSimResult
from app.schemas.wow.sim_results.guild_sim_member import GuildSimMember
from app.schemas.wow.sim_results.guild_sim_option import GuildSimOption
from app.schemas.wow.sim_results.guild_sim_resistance import GuildSimResistance
from app.schemas.wow.sim_results.guild_sim_slot import GuildSimSlot
from app.schemas.wow.sim_results.sim_baseline_not_counted import SimBaselineNotCounted
from app.schemas.wow.sim_results.sim_plan_submission import SimPlanSubmission
from app.schemas.wow.sim_results.sim_result_submission import SimResultSubmission


def apply_baseline(row: WowSimBaseline, plan: SimPlanSubmission, sheet_hash: str, now: datetime) -> None:
    """``computed_at`` moves only when the numbers are of another job."""
    if row.cache_key != plan.baseline.cache_key:
        row.computed_at = now
    row.sheet_hash = sheet_hash
    row.mode = plan.mode
    row.preset_id = plan.preset_id
    row.cache_key = plan.baseline.cache_key
    row.not_counted = plan.baseline.not_counted.model_dump(mode="json")
    if plan.baseline.metrics is not None:
        row.metrics = [fight.model_dump(mode="json") for fight in plan.baseline.metrics]


def apply_result(row: WowSimResult, result: SimResultSubmission, now: datetime) -> None:
    if row.cache_key != result.cache_key:
        row.computed_at = now
    # Names, crafters and the skill needed are not part of the key, so they are always taken.
    row.name = result.name
    row.crafters = result.crafters
    row.needs = result.needs
    row.not_counted = result.not_counted.model_dump(mode="json")
    row.resistance = result.resistance
    row.cache_key = result.cache_key
    if result.outcome is not None:
        row.verdict = result.outcome.verdict
        row.iterations = result.outcome.iterations
        row.metrics = [metric.model_dump(mode="json") for metric in result.outcome.metrics]


def _rank(row: WowSimResult) -> tuple[int, float, str]:
    """Upgrades, then trade-offs, then the rest, each by total gain (the runner's ``rankResults``)."""
    total = sum(metric["gain"] or 0 for metric in row.metrics)
    return SIM_VERDICTS.index(row.verdict), -total, f"{row.kind}:{row.candidate_id}"


def _served(row: WowSimResult) -> bool:
    """Upgrades and trade-offs; and an enchant that gains something, since on an empty enchant slot one
    under the sim's threshold is still a gain (the reader shows those only where the slot is unenchanted)."""
    if row.verdict != "not_upgrade":
        return True
    return row.kind == "enchant" and any((metric["gain"] or 0) > 0 for metric in row.metrics)


def _option(row: WowSimResult, crafters: list[str]) -> GuildSimOption:
    return GuildSimOption.model_validate({
        "kind": row.kind, "candidate_id": row.candidate_id, "name": row.name, "crafters": crafters,
        "needs": row.needs, "verdict": row.verdict, "iterations": row.iterations, "metrics": row.metrics,
        "not_counted": row.not_counted, "resistance": row.resistance, "computed_at": row.computed_at,
    })


def _slots(results: Sequence[WowSimResult], visible: frozenset[str]) -> list[GuildSimSlot]:
    by_slot: dict[str, list[tuple[WowSimResult, list[str]]]] = {}
    for row in sorted(results, key=_rank):
        crafters = [crafter for crafter in row.crafters if crafter in visible]
        if crafters:
            by_slot.setdefault(row.slot, []).append((row, crafters))
    return [
        GuildSimSlot(
            slot=slot, tried=len(rows),
            options=[_option(row, crafters) for row, crafters in rows if _served(row)],
            # Judged no upgrade with something on the new item left out, so possibly ranked too low.
            uncounted=[row.name for row, _ in rows if row.verdict == "not_upgrade" and row.not_counted["gained"]],
        )
        for slot, rows in sorted(by_slot.items())
    ]


def _resistance(
    baseline: WowSimBaseline, results: Sequence[WowSimResult], visible: frozenset[str],
) -> list[GuildSimResistance]:
    """Each school whose fight the member has numbers for: never one without their worn resistance."""
    worn = {fight["fight"]: fight.get("resistance") for fight in baseline.metrics}
    schools: list[GuildSimResistance] = []
    for school in SIM_RESIST_SCHOOLS:
        resistance = worn.get(f"resist_{school}")
        if resistance is None:
            continue
        rows = [row for row in results if row.focus == school]
        schools.append(GuildSimResistance(school=school, worn=resistance, slots=_slots(rows, visible)))
    return schools


def member_response(
    slug: str, baseline: WowSimBaseline, results: Sequence[WowSimResult], visible: frozenset[str],
) -> GuildSimMember:
    """Every upgrade and trade-off, then every other enchant, best first: the reader filters by crafter
    and by the slot being empty, so it needs them all.

    A result nobody in the guild can still make is left out.
    """
    not_counted = SimBaselineNotCounted.model_validate(baseline.not_counted)
    not_counted.crafts = [
        craft.model_copy(update={"crafters": crafters})
        for craft in not_counted.crafts
        if (crafters := [crafter for crafter in craft.crafters if crafter in visible])
    ]
    return GuildSimMember.model_validate({
        "slug": slug, "mode": baseline.mode, "preset_id": baseline.preset_id, "computed_at": baseline.computed_at,
        "metrics": baseline.metrics, "not_counted": not_counted,
        "slots": _slots([row for row in results if row.focus == "pve"], visible),
        "resistance": _resistance(baseline, results, visible),
    })

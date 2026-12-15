"""One change for a member: an upgrade, a trade-off, or an enchant judged no upgrade."""
from datetime import datetime

from pydantic import BaseModel

from app.core.wow_sim_results import SimCandidateKind, SimVerdict
from app.schemas.wow.sim_results.sim_metric import SimMetric
from app.schemas.wow.sim_results.sim_not_counted import SimNotCounted


class GuildSimOption(BaseModel):
    kind: SimCandidateKind
    candidate_id: int
    name: str
    # Live members who know the recipe.
    crafters: list[str]
    needs: str | None
    verdict: SimVerdict
    iterations: int
    metrics: list[SimMetric]
    not_counted: SimNotCounted
    # In a resistance fight: the member's resistance to its school with this change.
    resistance: int | None
    computed_at: datetime

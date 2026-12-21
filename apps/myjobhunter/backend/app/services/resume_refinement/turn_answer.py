from __future__ import annotations

from dataclasses import dataclass

from app.models.resume_refinement.session import ResumeRefinementSession
from app.services.ai_usage.ai_refusal import AiRefusal


@dataclass(frozen=True)
class TurnAnswer:
    """What a user's refinement action returns: the session (with its turns) and, when the daily
    cap held back the next suggestion after the action was saved, why."""

    session: ResumeRefinementSession
    ai_refusal: AiRefusal | None = None

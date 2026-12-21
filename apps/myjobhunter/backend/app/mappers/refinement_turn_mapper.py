from __future__ import annotations

from app.schemas.resume_refinement.ai_refusal_read import AiRefusalRead
from app.schemas.resume_refinement.session import SessionWithTurnsRead
from app.services.resume_refinement.turn_answer import TurnAnswer


def turn_answer_to_read(answer: TurnAnswer) -> SessionWithTurnsRead:
    """The response for a refinement action, with the refusal beside the session when there is one."""
    read = SessionWithTurnsRead.model_validate(answer.session)
    if answer.ai_refusal is None:
        return read
    return read.model_copy(update={"ai_refusal": AiRefusalRead.model_validate(answer.ai_refusal)})

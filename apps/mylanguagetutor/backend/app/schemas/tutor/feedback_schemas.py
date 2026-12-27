"""Schemas for POST /feedback/corrections (a learner flagging a correction)."""
from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict, Field


class CorrectionReportRequest(BaseModel):
    """Which correction the learner flagged: the turn, and the item's position
    in that turn's corrections. Ids only -- never the correction's text."""

    model_config = ConfigDict(extra="forbid")

    turn_id: uuid.UUID
    correction_index: int = Field(ge=0)

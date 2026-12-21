from dataclasses import dataclass


@dataclass(frozen=True)
class AiRefusal:
    """A refused AI call that did not fail its request: the caller's own action was saved first."""

    code: str
    reason: str
    retry_after_seconds: int | None

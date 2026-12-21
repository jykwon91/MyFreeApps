from pydantic import BaseModel


class AiRefusalRead(BaseModel):
    """Why the next suggestion was not generated after the user's action was saved (same fields as the 429 detail)."""

    code: str
    reason: str
    retry_after_seconds: int | None = None

    model_config = {"from_attributes": True}

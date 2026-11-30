from pydantic import BaseModel, ConfigDict, Field

from app.core.welcome_manual_constants import SHARE_UNLOCK_PIN_PATTERN


class WelcomeManualUnlockRequest(BaseModel):
    """Body for POST /public/welcome-manuals/{token}/unlock.

    The PIN travels in the body — never the URL or a query string — so it
    never lands in server access logs or browser history.
    """

    # Digits only, 1-12: the real PIN is ``SHARE_PIN_LENGTH`` digits (shorter
    # if set before that grew) and the guest form bounds entry at 12. Anything
    # else is refused with 422 before the service, so it is never counted, and
    # ``hmac.compare_digest`` (which raises on non-ASCII text) only sees ASCII.
    pin: str = Field(pattern=SHARE_UNLOCK_PIN_PATTERN)

    model_config = ConfigDict(extra="forbid")

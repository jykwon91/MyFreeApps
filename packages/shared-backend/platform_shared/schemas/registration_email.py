"""The email field of a sign-up form: a valid address, and not a throwaway inbox."""
from typing import Annotated

from pydantic import AfterValidator, EmailStr
from pydantic_core import PydanticCustomError

from platform_shared.core.disposable_email_domains import is_disposable_email

DISPOSABLE_EMAIL_ERROR_TYPE = "disposable_email"
DISPOSABLE_EMAIL_REJECTED_MESSAGE = (
    "Use a permanent email address. Sign-ups from temporary inbox services aren't accepted."
)


def _reject_disposable(email: str) -> str:
    if is_disposable_email(email):
        raise PydanticCustomError(DISPOSABLE_EMAIL_ERROR_TYPE, DISPOSABLE_EMAIL_REJECTED_MESSAGE)
    return email


# Use for the ``email`` of an app's fastapi-users ``UserCreate``: a disposable address gets a 422
# that names the email field, before any user row, verification email or password check.
RegistrationEmail = Annotated[EmailStr, AfterValidator(_reject_disposable)]

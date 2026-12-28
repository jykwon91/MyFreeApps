"""``RegistrationEmail`` accepts a real address and refuses a disposable one with a coded error."""
import pytest
from pydantic import BaseModel, ValidationError

from platform_shared.core.disposable_email_domains import DISPOSABLE_EMAIL_REJECTED_MESSAGE
from platform_shared.schemas.registration_email import DISPOSABLE_EMAIL_ERROR_TYPE, RegistrationEmail


class _SignUp(BaseModel):
    email: RegistrationEmail


def test_a_permanent_address_is_accepted() -> None:
    assert _SignUp(email="jane@example.com").email == "jane@example.com"


@pytest.mark.parametrize("email", ["someone@mailinator.com", "Someone@MAILINATOR.com", "x@10minutemail.com"])
def test_a_disposable_address_is_refused_on_the_email_field(email: str) -> None:
    with pytest.raises(ValidationError) as exc_info:
        _SignUp(email=email)
    [error] = exc_info.value.errors()
    assert (error["type"], error["loc"], error["msg"]) == (
        DISPOSABLE_EMAIL_ERROR_TYPE, ("email",), DISPOSABLE_EMAIL_REJECTED_MESSAGE,
    )


def test_an_invalid_address_still_fails_as_an_email() -> None:
    with pytest.raises(ValidationError) as exc_info:
        _SignUp(email="not-an-email")
    assert exc_info.value.errors()[0]["type"] == "value_error"

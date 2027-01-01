"""An invite to a throwaway inbox is refused up front: the invitee couldn't register, so it would be a dead end."""
import pytest
from app.schemas.platform.invite_create_request import InviteCreateRequest
from platform_shared.schemas.registration_email import DISPOSABLE_EMAIL_ERROR_TYPE
from platform_shared.testing.disposable_signup import DISPOSABLE_SIGNUP_ADDRESSES
from pydantic import ValidationError


@pytest.mark.parametrize("email", DISPOSABLE_SIGNUP_ADDRESSES)
def test_a_disposable_address_cannot_be_invited(email: str) -> None:
    with pytest.raises(ValidationError) as exc_info:
        InviteCreateRequest(email=email)
    assert [(e["loc"], e["type"]) for e in exc_info.value.errors()] == [(("email",), DISPOSABLE_EMAIL_ERROR_TYPE)]


def test_a_permanent_address_can_be_invited() -> None:
    assert InviteCreateRequest(email="jane@example.com").email == "jane@example.com"

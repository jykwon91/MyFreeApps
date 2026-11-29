"""What ``scrub_client_error_text`` removes from client-sent error text, and what it leaves."""
from __future__ import annotations

import uuid

import pytest

from platform_shared.auth.refresh_token import format_refresh_token, generate_refresh_secret
from platform_shared.core.scrub_client_error_text import REDACTED, scrub_client_error_text

_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhYmMifQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"


def test_an_email_keeps_only_its_domain() -> None:
    assert scrub_client_error_text("No account for jane.doe@example.com") == "No account for ***@example.com"


def test_a_jwt_is_removed() -> None:
    assert scrub_client_error_text(f"bad token {_JWT} here") == f"bad token {REDACTED} here"


def test_a_bearer_header_keeps_the_scheme_only() -> None:
    assert scrub_client_error_text("Authorization: Bearer abc.def-123") == f"Authorization: Bearer {REDACTED}"


def test_a_phone_refresh_token_is_removed() -> None:
    token = format_refresh_token(uuid.uuid4(), generate_refresh_secret(), "signing-key")
    assert scrub_client_error_text(f"refresh failed: {token}") == f"refresh failed: {REDACTED}"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("GET /auth/reset?token=s3cr3t&x=1", f"GET /auth/reset?token={REDACTED}&x=1"),
        ('{"refresh_token":"abc","ok":true}', f'{{"refresh_token":"{REDACTED}","ok":true}}'),
        ("password: hunter2", f"password: {REDACTED}"),
        ("api_key=sk-live-123", f"api_key={REDACTED}"),
    ],
)
def test_a_named_secret_keeps_its_name(text: str, expected: str) -> None:
    assert scrub_client_error_text(text) == expected


def test_a_long_hex_value_is_removed() -> None:
    assert scrub_client_error_text("sig " + "a1" * 32) == f"sig {REDACTED}"


def test_ordinary_error_text_is_unchanged() -> None:
    text = "TypeError: Cannot read property 'id' of undefined\n    at RecipeScreen (index.android.bundle:1:23456)"
    assert scrub_client_error_text(text) == text


def test_a_turnstile_code_is_unchanged() -> None:
    assert scrub_client_error_text("Turnstile error 300030") == "Turnstile error 300030"


def test_scrubbing_twice_changes_nothing_more() -> None:
    once = scrub_client_error_text(f"jane@example.com Bearer {_JWT} token=x")
    assert scrub_client_error_text(once) == once

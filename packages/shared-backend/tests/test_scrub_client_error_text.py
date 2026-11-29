"""What ``scrub_client_error_text`` removes from client-sent error text, and what it leaves."""
from __future__ import annotations

import time
import uuid

import pytest

from platform_shared.auth.refresh_token import format_refresh_token, generate_refresh_secret
from platform_shared.core.scrub_client_error_text import REDACTED, scrub_client_error_text

_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhYmMifQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"


def test_an_email_keeps_only_its_domain() -> None:
    assert scrub_client_error_text("No account for jane.doe@example.com") == "No account for ***@example.com"


def test_a_jwt_is_removed() -> None:
    assert scrub_client_error_text(f"bad token {_JWT} here") == f"bad token {REDACTED} here"


def test_a_jwt_after_a_dot_or_before_a_full_stop_is_removed() -> None:
    assert scrub_client_error_text(f"url.{_JWT}.") == f"url.{REDACTED}."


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


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("x-api-key: k_abc123", f"x-api-key: {REDACTED}"),
        ("csrf_token=abc", f"csrf_token={REDACTED}"),
        ("client-secret='a b c'", f"client-secret='{REDACTED}'"),
        ("sessionid=abc; theme=dark", f"sessionid={REDACTED}; theme=dark"),
        ("otp: 123456", f"otp: {REDACTED}"),
    ],
)
def test_a_name_ending_in_a_secret_word_is_redacted(text: str, expected: str) -> None:
    assert scrub_client_error_text(text) == expected


@pytest.mark.parametrize(
    "text",
    ["monkey=banana", "tokenizer=bert", "keyboard: qwerty", "codec=h264", "statement: ok"],
)
def test_a_name_that_only_starts_with_a_secret_word_is_kept(text: str) -> None:
    assert scrub_client_error_text(text) == text


def test_every_cookie_pair_is_redacted() -> None:
    text = "Cookie: session=abc; csrftoken=def; theme=dark\nnext line"
    assert scrub_client_error_text(text) == f"Cookie: {REDACTED}\nnext line"


def test_the_whole_credential_after_an_auth_scheme_is_redacted() -> None:
    text = "Authorization: Basic dXNlcjpwYXNz extra words"
    assert scrub_client_error_text(text) == f"Authorization: Basic {REDACTED}"


def test_a_bearer_credential_in_free_text_is_redacted() -> None:
    assert scrub_client_error_text("sent Bearer abcDEF123456 to /me") == f"sent Bearer {REDACTED} to /me"


@pytest.mark.parametrize("text", ["the bearer of bad news", "basic authentication failed", "Bearer token missing"])
def test_the_word_bearer_on_its_own_is_kept(text: str) -> None:
    assert scrub_client_error_text(text) == text


@pytest.mark.parametrize(
    "key",
    [
        "sk-proj-abcdefghijklmnop1234",
        "sk-ant-api03-abcdefghijklmnop",
        "ghp_abcdefghijklmnopqrstuvwxyz0123",
        "gho_abcdefghijklmnopqrstuvwxyz0123",
        "whsec_abcdefghijklmnop1234",
        "access-production-12345678-aaaa-bbbb",
        "access-sandbox-12345678-aaaa-bbbb",
        "sk_live_abcdefghij1234",
        "AKIAABCDEFGHIJKLMNOP",
    ],
)
def test_a_key_with_a_known_prefix_is_redacted(key: str) -> None:
    assert scrub_client_error_text(f"failed with {key} today") == f"failed with {REDACTED} today"


def test_a_random_base64url_run_is_redacted() -> None:
    run = "Qm9vbXRvd25TZXNzaW9uX3Y5ZkpxNzI4"
    assert scrub_client_error_text(f"/files/{run}/open") == f"/files/{REDACTED}/open"


@pytest.mark.parametrize(
    "text",
    [
        "at RecipeDetailScreenContainerWithHeader (bundle:1:2)",
        "com.facebook.react.bridge.JSApplicationIllegalArgumentException",
        "useSyncExternalStoreWithSelector_production_min",
    ],
)
def test_a_long_identifier_is_kept(text: str) -> None:
    assert scrub_client_error_text(text) == text


def test_a_percent_encoded_email_keeps_only_its_domain() -> None:
    assert scrub_client_error_text("/reset?email=jane.doe%40example.com&x=1") == "/reset?email=***%40example.com&x=1"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("ssn 123-45-6789 rejected", f"ssn {REDACTED} rejected"),
        ("EIN 12-3456789 rejected", f"EIN {REDACTED} rejected"),
    ],
)
def test_ssn_and_ein_shapes_are_redacted(text: str, expected: str) -> None:
    assert scrub_client_error_text(text) == expected


@pytest.mark.parametrize("text", ["version 2026-11-29", "phone 555-123-45678", "1.4.2-beta"])
def test_dates_and_versions_are_kept(text: str) -> None:
    assert scrub_client_error_text(text) == text


_ADVERSARIAL = [
    "a" * 8000,
    "a-" * 4000,
    "token_" * 1333,
    "a%40" * 2000,
    "a@" * 4000,
    "a@a." * 2000,
    "aB3" * 2666,
    "a" * 7999 + "g",
    "bearer " * 1142,
    '"' * 8000,
    "Authorization: " * 533,
    "x=" * 4000,
    "eyJ" + "a." * 3998,
    "1-" * 4000,
    "eyJ" * 2666,
    ".eyJa" * 1600,
    "%" * 8000,
    " %" * 4000,
]


@pytest.mark.parametrize("text", _ADVERSARIAL, ids=lambda text: repr(text[:8]))
def test_no_input_makes_the_scrubber_slow(text: str) -> None:
    started = time.perf_counter()
    scrub_client_error_text(text)
    assert time.perf_counter() - started < 0.1


@pytest.mark.parametrize(
    "text",
    [
        f"Authorization: Bearer {_JWT}",
        '{"refresh_token":"abc","password":"x"}',
        "Cookie: a=1; b=2",
        "jane%40example.com token=x sk-ant-abcdefghijklmnop1234 123-45-6789",
        "Qm9vbXRvd25TZXNzaW9uX3Y5ZkpxNzI4 x-api-key: abc",
    ],
)
def test_every_shape_is_idempotent(text: str) -> None:
    once = scrub_client_error_text(text)
    assert scrub_client_error_text(once) == once

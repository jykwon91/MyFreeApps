"""Lookup tests for the disposable email blocklist (T0)."""
from __future__ import annotations

import pytest

from platform_shared.core.disposable_email import is_disposable_email
from platform_shared.core.disposable_email_domains import DISPOSABLE_EMAIL_DOMAINS


def test_known_disposable_blocked() -> None:
    assert is_disposable_email("user@mailinator.com") is True
    assert is_disposable_email("test@yopmail.com") is True
    assert is_disposable_email("foo@10minutemail.com") is True


def test_legitimate_domain_not_blocked() -> None:
    assert is_disposable_email("real-user@gmail.com") is False
    assert is_disposable_email("alice@company.com") is False


def test_case_insensitive() -> None:
    assert is_disposable_email("USER@MAILINATOR.COM") is True
    assert is_disposable_email("user@MailInator.Com") is True


def test_invalid_email_returns_false() -> None:
    assert is_disposable_email("") is False
    assert is_disposable_email("no-at-sign") is False
    assert is_disposable_email("@") is False


def test_blocklist_is_non_empty() -> None:
    # Sanity check — if someone accidentally truncates the literal, we'll see it.
    assert len(DISPOSABLE_EMAIL_DOMAINS) > 100


@pytest.mark.parametrize("email", [
    "alias@jason.33mail.com",
    "a@sub.mailinator.com",
    "a@x.y.mailinator.com",
    "A@Sub.MAILINATOR.Com",
    "a@mailinator.com.",
    "a@sub.mailinator.com.",
    "a@mailinator.com\u3002",
    "a@mailinator.com\uff0e",
    "a@mailinator\u3002com",
    "  a@sub.mailinator.com  ",
    "a@\uff4d\uff41\uff49\uff4c\uff49\uff4e\uff41\uff54\uff4f\uff52.com",
    "a@sub.\uff4d\uff41\uff49\uff4c\uff49\uff4e\uff41\uff54\uff4f\uff52.com",
])
def test_a_listed_domain_blocks_itself_and_every_subdomain(email: str) -> None:
    assert is_disposable_email(email) is True


@pytest.mark.parametrize("email", [
    "a@mymailinator.com",
    "a@mailinator.com.example.org",
    "a@mailinator.co",
    "a@ailinator.com",
    "a@mail.gmail.com",
    "a@gmail.com.mailinator.example",
    "a@mailinator-com.example.org",
    "a@com",
    "a@m\u00fcnchen.de",
    "a@xn--mnchen-3ya.de",
    "a@sub..mailinator.com",
    "a@.",
])
def test_lookalikes_and_unlisted_domains_are_not_blocked(email: str) -> None:
    assert is_disposable_email(email) is False

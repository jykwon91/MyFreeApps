"""Comparing and combining email addresses.

Two spellings that differ only in case or surrounding spaces are the same
address: sending to both would email one person twice.
"""
from __future__ import annotations


def blank_to_none(value: object) -> object:
    """A request's address field: trimmed, and None when left blank."""
    if isinstance(value, str):
        return value.strip() or None
    return value


def normalized_email_address(address: str | None) -> str:
    """The spelling two addresses are compared by."""
    return (address or "").strip().casefold()


def same_email_address(first: str | None, second: str | None) -> bool:
    """True when both are filled in and name the same address."""
    key = normalized_email_address(first)
    return bool(key) and key == normalized_email_address(second)


def distinct_email_addresses(*addresses: str | None) -> tuple[str, ...]:
    """The filled-in addresses, trimmed, in the order given, each one once."""
    found: dict[str, str] = {}
    for address in addresses:
        key = normalized_email_address(address)
        if key:
            found.setdefault(key, (address or "").strip())
    return tuple(found.values())

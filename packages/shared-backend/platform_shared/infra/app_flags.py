"""Reading the phone-app flags of an app.yaml: each is a bool, and a typo or a flag without its prerequisite raises."""
from __future__ import annotations

from typing import Any


def is_mobile_app(config: dict[str, Any]) -> bool:
    """Read the ``mobile`` flag. Absent means false; anything but a bool is a typo."""
    enabled = config.get("mobile", False)
    if not isinstance(enabled, bool):
        raise ValueError(f"mobile must be true/false, got {enabled!r}")
    return enabled


def has_phone_sign_in(config: dict[str, Any]) -> bool:
    """Whether the app's phone app signs in: ``mobile`` and ``mobile_sign_in``, which defaults to true."""
    enabled = config.get("mobile_sign_in", True)
    if not isinstance(enabled, bool):
        raise ValueError(f"mobile_sign_in must be true/false, got {enabled!r}")
    if "mobile_sign_in" in config and not is_mobile_app(config):
        raise ValueError("mobile_sign_in is only for an app with mobile: true")
    return is_mobile_app(config) and enabled


def has_mobile_release(config: dict[str, Any]) -> bool:
    """Read the ``mobile_release`` flag. Absent means false; it needs ``mobile: true``."""
    enabled = config.get("mobile_release", False)
    if not isinstance(enabled, bool):
        raise ValueError(f"mobile_release must be true/false, got {enabled!r}")
    if enabled and not is_mobile_app(config):
        raise ValueError("mobile_release is only for an app with mobile: true")
    return enabled


def has_automated_mobile_update(config: dict[str, Any]) -> bool:
    """Read ``automated_mobile_update``: true when absent; false needs ``mobile_release: true``."""
    enabled = config.get("automated_mobile_update", True)
    if not isinstance(enabled, bool):
        raise ValueError(f"automated_mobile_update must be true/false, got {enabled!r}")
    if "automated_mobile_update" in config and not has_mobile_release(config):
        raise ValueError("automated_mobile_update is only for an app with mobile_release: true")
    return enabled

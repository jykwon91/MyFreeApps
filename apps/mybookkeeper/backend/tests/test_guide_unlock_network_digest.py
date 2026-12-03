"""Known answer for the key that hashes a guest's network before a
welcome-manual PIN attempt is stored.

Computed under a fixed test secret (never the real key) with the inline
HKDF + HMAC this digest used before it moved to the shared ``derive_key`` and
``blind_index``, so the move can't have changed what is stored.
"""
from __future__ import annotations

from unittest.mock import patch

import pytest

from app.core import security
from app.core.config import settings


@pytest.fixture(autouse=True)
def _test_secret():
    security._guide_unlock_network_key = None
    with patch.object(settings, "encryption_key", "test-secret"):
        yield
    security._guide_unlock_network_key = None


def test_known_answer() -> None:
    assert security.guide_unlock_network_digest("203.0.113.0/24") == (
        "3fb0a9e8430ad8fd3e01cad86fa919bb5a5c6a3691f1bf446936f18666c1ca67"
    )

"""Raised when a ``side`` query value is not side_a, side_b or any."""
from __future__ import annotations


class InvalidSideFilterError(Exception):
    """The message is the operator-facing 422 ``detail``."""

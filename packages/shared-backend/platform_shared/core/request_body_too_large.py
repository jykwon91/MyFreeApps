"""A request body went over the cap while it was being read."""
from __future__ import annotations


class RequestBodyTooLarge(Exception):
    """Reading stopped at the cap; the rest of the body was not read. Maps to HTTP 413."""

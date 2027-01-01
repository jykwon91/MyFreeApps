"""Raised when claiming a chapter finds its last attempt died holding the claim: it is abandoned."""
from __future__ import annotations


class ChapterAbandonedError(Exception):
    """The chapter was abandoned by this claim (it kills its sync every time); nothing is left to run."""

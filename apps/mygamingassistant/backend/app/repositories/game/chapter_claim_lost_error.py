"""Raised when a sync's chapter claim was taken over before it finished."""
from __future__ import annotations


class ChapterClaimLostError(Exception):
    """Another sync took over the claim (this one outlived ``CLAIM_LEASE``)."""

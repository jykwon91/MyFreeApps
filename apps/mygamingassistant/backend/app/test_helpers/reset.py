"""Test-only rate-limit reset endpoint.

Clears the in-memory per-network rate-limit buckets so E2E tests don't trip
throttling when many tests share 127.0.0.1 as the client IP.
"""
from fastapi import APIRouter, HTTPException

from app.core.config import settings
from app.core.rate_limit import (
    email_verify_limiter,
    login_limiter,
    password_reset_limiter,
    password_reset_submit_limiter,
    health_limiter,
    public_asset_limiter,
    public_read_limiter,
    totp_limiter,
)

router = APIRouter()


def _require_test_mode() -> None:
    if not settings.mga_enable_test_helpers:
        raise HTTPException(status_code=404, detail="Not found")


@router.post("/reset-rate-limit")
async def reset_rate_limit() -> dict[str, str]:
    """Reset the sign-in, account-email and public read limits (both the per-network and the /48 budgets).

    Only available when MGA_ENABLE_TEST_HELPERS=1. Returns 404 in production.
    """
    _require_test_mode()
    for limiter in (
        login_limiter,
        totp_limiter,
        password_reset_limiter,
        password_reset_submit_limiter,
        health_limiter,
        email_verify_limiter,
        public_read_limiter,
        public_asset_limiter,
    ):
        limiter.reset()
    return {"status": "cleared"}

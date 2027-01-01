"""Pre-queue checks for emailing a lease to its tenant, mapped to HTTP errors, and its send allowance."""
from __future__ import annotations

import logging
import uuid

from fastapi import HTTPException

from app.core.context import RequestContext
from app.core.lease_email_limit_constants import LEASE_EMAIL_RATE_LIMITED
from app.core.rate_limit import RateLimiter, lease_email_per_lease_limiter, lease_email_per_user_limiter
from app.services.leases import lease_email_service

logger = logging.getLogger(__name__)


async def require_tenant_email(
    lease_id: uuid.UUID, ctx: RequestContext, attachment_ids: set[uuid.UUID] | None = None,
) -> None:
    """Raise the 403/404/422 that stops a send before anything is queued."""
    try:
        await lease_email_service.assert_can_email_tenant(
            lease_id=lease_id,
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            attachment_ids=attachment_ids,
        )
    except lease_email_service.DemoWorkspaceEmailError as exc:
        raise HTTPException(
            status_code=403, detail="This feature is not available for demo accounts",
        ) from exc
    except lease_email_service.LeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except lease_email_service.ApplicantEmailMissingError as exc:
        raise HTTPException(
            status_code=422, detail="applicant_email_missing",
        ) from exc
    except lease_email_service.InvalidEmailAttachmentError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _lease_email_buckets(lease_id: uuid.UUID, ctx: RequestContext) -> tuple[tuple[RateLimiter, str], ...]:
    return (
        (lease_email_per_lease_limiter, f"lease-email-lease:{lease_id}"),
        (lease_email_per_user_limiter, f"lease-email-user:{ctx.user_id}"),
    )


def refuse_if_lease_email_limited(lease_id: uuid.UUID, ctx: RequestContext) -> None:
    """Raise 429 when either allowance is spent. Records nothing.

    The body's detail is ``{"code": "lease_email_rate_limited", "retry_after_seconds": N}``,
    the longer of the two waits; the same number goes in ``Retry-After``. The body is what
    the web and phone apps read (their base query keeps no headers). Checked before anything
    changes, so a refused extension extends nothing.
    """
    waits = [
        wait
        for limiter, key in _lease_email_buckets(lease_id, ctx)
        if (wait := limiter.retry_after_seconds(key)) is not None
    ]
    if waits:
        wait = max(waits)
        raise HTTPException(
            status_code=429,
            detail={"code": LEASE_EMAIL_RATE_LIMITED, "retry_after_seconds": wait},
            headers={"Retry-After": str(wait)},
        )


def record_lease_email(lease_id: uuid.UUID, ctx: RequestContext) -> None:
    """Count one queued send against the lease's and the user's allowance.

    ``email-tenant`` checks and records with no await between, so on one worker it never
    overshoots. ``/extend`` checks before extending and records after, so extensions running at
    the same time can each pass the check and overshoot by a few; that is logged, never refused
    here, because the send is already decided.
    """
    for limiter, key in _lease_email_buckets(lease_id, ctx):
        if not limiter.try_acquire(key):
            logger.warning("Lease email allowance overshot by a concurrent send: lease=%s", lease_id)


def spend_automatic_lease_email(lease_id: uuid.UUID, ctx: RequestContext) -> int | None:
    """Count the one automatic send on a lease's first generate against the user's allowance.

    Returns None when the send may go (and is counted), or the seconds until the user's allowance
    frees up when it is spent, in which case nothing is counted and the caller skips the email.
    Only the per-user allowance applies: a lease's first generate happens once, so the per-lease
    one never binds, but a script creating many leases would otherwise send without limit.
    Unlike a manual send this never refuses the request, so generating the lease never fails on it.
    """
    key = f"lease-email-user:{ctx.user_id}"
    wait = lease_email_per_user_limiter.retry_after_seconds(key)
    if wait is not None:
        logger.warning(
            "Automatic lease email skipped, per-user allowance spent: lease=%s user=%s organization=%s retry_after_seconds=%s",
            lease_id, ctx.user_id, ctx.organization_id, wait,
        )
        return wait
    if not lease_email_per_user_limiter.try_acquire(key):
        logger.warning("Lease email allowance overshot by a concurrent send: lease=%s", lease_id)
    return None

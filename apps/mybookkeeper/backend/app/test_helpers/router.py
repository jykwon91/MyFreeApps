"""Unified test-helpers router.

Aggregates the sub-routers (auth, client_error_seed, seed, attribution_seed, lease_template_seed, document_seed, extraction_seed, gmail_seed, gmail_sync_seed, rent_seed, sms_consent_seed, tax_seed, tax_advisor_seed, mocks) into a single router
suitable for conditional mounting in ``app/main.py``.
"""

from fastapi import APIRouter

from app.test_helpers import (
    attribution_seed,
    auth,
    client_error_seed,
    document_seed,
    extraction_seed,
    gmail_seed,
    gmail_sync_seed,
    lease_template_seed,
    member_seed,
    mocks,
    rent_seed,
    seed,
    sms_consent_seed,
    tax_advisor_seed,
    tax_seed,
)

router = APIRouter(tags=["test"])

router.include_router(auth.router)
router.include_router(client_error_seed.router)
router.include_router(seed.router)
router.include_router(attribution_seed.router)
router.include_router(lease_template_seed.router)
router.include_router(document_seed.router)
router.include_router(extraction_seed.router)
router.include_router(member_seed.router)
router.include_router(gmail_seed.router)
router.include_router(gmail_sync_seed.router)
router.include_router(rent_seed.router)
router.include_router(sms_consent_seed.router)
router.include_router(tax_seed.router)
router.include_router(tax_advisor_seed.router)
router.include_router(mocks.router)

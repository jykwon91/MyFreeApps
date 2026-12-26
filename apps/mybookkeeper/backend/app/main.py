import asyncio
import logging
from datetime import datetime, timezone

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from platform_shared.api.admin_router import build_admin_router
from platform_shared.api.transparency_router import build_transparency_router
from platform_shared.api.users_router import build_users_router
from platform_shared.core.boot_guards import check_test_mode_off
from platform_shared.core.git import resolve_git_commit
from platform_shared.core.lifespan import create_app_lifespan
from platform_shared.core.logging_safety import install_crlf_safe_logging
from platform_shared.core.openapi import docs_kwargs
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.core.request_audit_middleware import RequestAuditMiddleware
from sqlalchemy import text

from app.core.audit import AUDIT_CONFIG
from app.core.auth import auth_backend, fastapi_users
from app.core.config import settings
from app.core.observability import init_sentry
from app.core.permissions import current_admin, current_strict_superuser

GIT_COMMIT = resolve_git_commit()
STARTUP_TIMESTAMP = datetime.now(timezone.utc).isoformat()

from app.api import (
    account,
    activities,
    admin,
    analytics,
    applicants,
    attribution,
    audit,
    blackouts,
    booking_statements,
    budgets,
    calendar,
    cash_flow,
    classification_rules,
    client_errors,
    costs,
    db_admin,
    demo,
    documents,
    exports,
    financial_accounts,
    health_dashboard,
    holdings,
    imports,
    inquiries,
    insurance_benchmarks,
    insurance_market,
    insurance_policies,
    integrations,
    lease_templates,
    listings,
    loan_payees,
    market_rate_benchmarks,
    mobile_auth,
    monthly_expenses,
    mortgage_market,
    mortgages,
    net_worth,
    organizations,
    personal_finances,
    personal_transfers,
    plaid,
    prompts,
    properties,
    public_inquiries,
    public_welcome_manuals,
    reconciliation,
    rent_ledger,
    rent_receipts,
    rent_reminders,
    reply_templates,
    savings,
    screening,
    signed_lease_attachments,
    signed_leases,
    sms_consents,
    spending_categories,
    summary,
    tax_completeness,
    tax_documents,
    tax_profile,
    tax_returns,
    tax_year_profiles,
    taxpayer_profiles,
    tenants,
    totp,
    transactions,
    utility_plans,
    vendors,
    welcome_manual_places,
    welcome_manual_rooms,
    welcome_manual_section_fields,
    welcome_manual_section_images,
    welcome_manuals,
)
from app.core.admin_key_boot_guard import check_admin_api_key_strength
from app.core.plaid_boot_guard import check_plaid_configured
from app.core.rate_limit import (
    check_account_not_locked,
    check_email_verify_rate_limit,
    check_login_rate_limit,
    check_health_rate_limit,
    check_password_reset_rate_limit,
    check_register_rate_limit,
    require_turnstile,
)
from app.core.sms_sender_boot_guard import check_sms_sender_configured
from app.db.session import AsyncSessionLocal
from app.schemas.user.user import UserCreate, UserRead, UserUpdate
from app.services.storage.bucket_initializer import ensure_bucket
from app.services.system.admin_service import shared_admin_user_service
from app.services.user import account_deletion_service
from app.workers.upload_processor_worker import main as worker_main

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
# Escape CR/LF + ANSI in every interpolated log message, so a request-supplied
# value can never forge a log record (log injection). Applied at the handler
# boundary, so it covers every call site in the process without per-call work.
install_crlf_safe_logging()


_worker_task: asyncio.Task[None] | None = None


async def _on_startup() -> None:
    """MBK-specific startup: refuse to boot without Plaid outside dev, then
    spawn the upload-processor worker.

    The worker pulls Document rows in status=processing and runs the
    extraction pipeline; if RUN_UPLOAD_WORKER is False (e.g. running
    a one-off migration container), we skip it so the same image can
    boot without grabbing the queue.

    The platform-wide transparency cost sync deliberately does NOT start
    here: the API runs one process per uvicorn worker, and the sync must run
    in exactly one. It runs in ``app.workers.scheduler_worker`` instead.
    """
    global _worker_task
    check_admin_api_key_strength(admin_api_key=settings.admin_api_key)
    check_plaid_configured(
        environment=settings.environment,
        plaid_client_id=settings.plaid_client_id,
        plaid_secret=settings.plaid_secret,
        frontend_url=settings.frontend_url,
    )
    check_sms_sender_configured(
        sms_backend=settings.sms_backend,
        sms_sender_user_id=settings.sms_sender_user_id,
    )
    if settings.run_upload_worker:
        async def _run_worker() -> None:
            try:
                await worker_main()
            except asyncio.CancelledError:
                pass

        _worker_task = asyncio.create_task(_run_worker())


async def _on_shutdown() -> None:
    """MBK-specific shutdown: cancel the upload worker."""
    global _worker_task
    if _worker_task and not _worker_task.done():
        _worker_task.cancel()
        try:
            await _worker_task
        except asyncio.CancelledError:
            pass


lifespan = create_app_lifespan(
    settings=settings,
    audit_config=AUDIT_CONFIG,
    prune_client_errors=client_errors.prune_on_startup,
    init_sentry=init_sentry,
    bucket_init=ensure_bucket,
    # Rent-reminder texts are optional (console = texts off), but a Twilio
    # setup must be complete or the deploy fails.
    sms_optional=True,
    anthropic_required=True,
    on_startup=_on_startup,
    on_shutdown=_on_shutdown,
)


app = FastAPI(
    title="MyBookkeeper API",
    lifespan=lifespan,
    **docs_kwargs(settings.environment),
)

# Innermost, so its 413 still gets CORS headers and an access-log line.
app.add_middleware(JsonBodySurrogateMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"^chrome-extension://.*$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.add_middleware(RequestAuditMiddleware, secret_key=settings.secret_key)


# Auth routes (rate-limited). Only /login is gated: logout sends no credentials.
_auth_router = fastapi_users.get_auth_router(auth_backend)
for _route in _auth_router.routes:
    if getattr(_route, "path", None) == "/login":
        _route.dependencies.append(Depends(check_login_rate_limit))
        _route.dependencies.append(Depends(check_account_not_locked))

app.include_router(_auth_router, prefix="/auth/jwt", tags=["auth"])
app.include_router(
    fastapi_users.get_register_router(UserRead, UserCreate),
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_register_rate_limit)],
)
_reset_router = fastapi_users.get_reset_password_router()
for _route in _reset_router.routes:
    if getattr(_route, "path", None) == "/forgot-password":
        _route.dependencies.append(Depends(require_turnstile))
app.include_router(
    _reset_router,
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_password_reset_rate_limit)],
)
app.include_router(
    fastapi_users.get_verify_router(UserRead),
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_email_verify_rate_limit)],
)
# Register account self-service routes BEFORE the fastapi-users users router so that
# DELETE /users/me is matched here rather than by DELETE /users/{id}.
app.include_router(account.router)
app.include_router(
    build_users_router(
        fastapi_users=fastapi_users,
        user_read=UserRead,
        user_update=UserUpdate,
        current_strict_superuser=current_strict_superuser,
        prepare_deletion=account_deletion_service.prepare_deletion,
    ),
    prefix="/users",
    tags=["users"],
)

# App routes
app.include_router(documents.router)
app.include_router(properties.router)
app.include_router(listings.router)
app.include_router(listings.channels_router)
app.include_router(listings.channel_listings_router)
app.include_router(blackouts.router)
app.include_router(welcome_manuals.router)
app.include_router(welcome_manual_places.router)
app.include_router(welcome_manual_rooms.router)
app.include_router(welcome_manual_section_images.router)
app.include_router(welcome_manual_section_fields.router)
# Public iCal feed — unauthenticated, follows a stable channel-facing
# path (``/calendar/{token}.ics``). Mounted separately from the
# authenticated calendar viewer below so the two have independent
# dependency stacks.
app.include_router(calendar.router)
# Authenticated unified calendar viewer — declared separately because it
# has different auth/rate-limit needs from the public iCal feed above.
app.include_router(calendar.events_router)
# Phase 2 — Gmail booking review queue.
app.include_router(calendar.review_queue_router)
app.include_router(inquiries.router)
# Public inquiry form (T0) — unauthenticated. The router declares no prefix
# because production Caddy (``uri strip_prefix /api``) and the Vite dev proxy
# already drop the ``/api`` segment before requests reach FastAPI. See the
# detailed comment in ``api/public_inquiries.py``.
app.include_router(public_inquiries.router)
# Public welcome-manual share link — unauthenticated, PIN-protected. Same
# no-/api-prefix reasoning as public_inquiries above.
app.include_router(public_welcome_manuals.router)
# The public text sign-up page posts here, signed out; the texting account reads it.
app.include_router(sms_consents.router)
app.include_router(applicants.router)
app.include_router(lease_templates.router)
app.include_router(signed_leases.router)
app.include_router(signed_lease_attachments.router)
app.include_router(insurance_policies.router)
app.include_router(insurance_benchmarks.router)
app.include_router(insurance_market.router)
app.include_router(mortgages.router)
app.include_router(financial_accounts.router)
app.include_router(net_worth.router)
app.include_router(savings.router)
app.include_router(budgets.router)
app.include_router(holdings.router)
app.include_router(cash_flow.router)
app.include_router(personal_finances.router)
app.include_router(monthly_expenses.router)
app.include_router(plaid.router)
app.include_router(spending_categories.router)
app.include_router(mortgage_market.router)
app.include_router(utility_plans.router)
app.include_router(market_rate_benchmarks.router)
app.include_router(screening.router)
app.include_router(vendors.router)
app.include_router(reply_templates.router)
app.include_router(tenants.router)
app.include_router(rent_receipts.router)
app.include_router(rent_ledger.router)
app.include_router(rent_reminders.router)
app.include_router(summary.router)
app.include_router(integrations.router)
app.include_router(audit.router)
# Shared platform admin router — generic user-management endpoints
# (list/role/activate/deactivate/superuser/stats-users). Mounted before
# the MBK-specific admin router so both sets of routes live under
# /admin without path collisions.
app.include_router(
    build_admin_router(
        service=shared_admin_user_service,
        current_admin=current_admin,
        current_strict_superuser=current_strict_superuser,
    )
)

# Public transparency / support endpoints (shared): GET /transparency +
# POST /donations/kofi-webhook. Unauthenticated by design — the public
# /support page reads it, and Ko-fi posts donations to the one primary app
# (the app with kofi_verification_token set; every other app 404s the
# webhook). Resource-level paths; host Caddy strips the /api prefix.
app.include_router(build_transparency_router(settings))
app.include_router(admin.router)
app.include_router(db_admin.router)
app.include_router(prompts.router)
app.include_router(organizations.router)
app.include_router(attribution.router)
app.include_router(personal_transfers.router)
app.include_router(loan_payees.router)
app.include_router(transactions.router)
app.include_router(booking_statements.router)
app.include_router(reconciliation.router)
app.include_router(tax_profile.router)
app.include_router(tax_returns.router)
app.include_router(tax_documents.router)
app.include_router(tax_completeness.router)
app.include_router(tax_year_profiles.router)
app.include_router(activities.router)
app.include_router(exports.router)
app.include_router(imports.router)
app.include_router(classification_rules.router)
app.include_router(costs.router)
app.include_router(health_dashboard.router)
# Errors the phone app and the website report, signed in or not.
app.include_router(client_errors.router)
app.include_router(totp.router)
app.include_router(mobile_auth.router)
app.include_router(taxpayer_profiles.router)
app.include_router(demo.router)
app.include_router(analytics.router)
check_test_mode_off(
    flag_name="ALLOW_TEST_ADMIN_PROMOTION",
    flag_is_on=settings.allow_test_admin_promotion,
    environment=settings.environment,
    environment_is_explicit=settings.environment_is_explicit,
)
if settings.allow_test_admin_promotion:
    from app.test_helpers.router import router as test_helpers_router
    app.include_router(test_helpers_router)


@app.get("/health", dependencies=[Depends(check_health_rate_limit)])
async def health():
    try:
        async with AsyncSessionLocal() as db:
            await db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected", "version": GIT_COMMIT}
    except Exception:
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "unreachable", "version": GIT_COMMIT},
        )


# Declared WITHOUT the ``/api`` prefix on purpose. Both the docker Caddy
# (``uri strip_prefix /api``) and the Vite dev proxy (``rewrite``) remove the
# prefix before the request reaches FastAPI, so a route declared as
# ``/api/version`` is unreachable from a browser in every environment.
@app.get("/version")
async def version():
    return {"commit": GIT_COMMIT, "timestamp": STARTUP_TIMESTAMP}

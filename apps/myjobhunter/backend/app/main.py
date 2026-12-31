import logging
import os
from datetime import datetime, timezone

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from platform_shared.core.boot_guards import check_test_mode_off
from platform_shared.core.http_client_logging import quiet_http_client_loggers
from platform_shared.core.lifespan import create_app_lifespan
from platform_shared.core.openapi import docs_kwargs
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.core.logging_safety import install_crlf_safe_logging
from platform_shared.api.admin_router import build_admin_router
from platform_shared.api.transparency_router import build_transparency_router
from platform_shared.api.users_router import build_users_router
from platform_shared.core.request_audit_middleware import RequestAuditMiddleware
from platform_shared.services.daily_usage_prune_service import build_daily_usage_prune_hook

from app.api.ai_quota_guard import ai_features_not_enabled_handler, ai_quota_exceeded_handler
from app.services.ai_usage.ai_features_not_enabled import AiFeaturesNotEnabled
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.api import account, admin, admin_invites, application_contacts_legacy, applications, applications_list, client_errors, companies, demo, discover, discover_company, documents, health, integrations, job_analysis, linkedin_connections, mobile_auth, people, profile, resume_refinement, resumes, totp
from app.core.audit import AUDIT_CONFIG
from app.core.claude_call_tracking_middleware import ClaudeCallTrackingMiddleware
from app.core.auth import auth_backend, fastapi_users
from app.core.permissions import current_admin, current_strict_superuser
from app.core.config import settings
from app.core.version import GIT_COMMIT
from app.core.observability import init_sentry
from app.db.session import unit_of_work
from app.core.rate_limit import (
    check_account_not_locked,
    check_email_verify_rate_limit,
    check_login_rate_limit,
    check_password_reset_rate_limit,
    check_register_rate_limit,
    require_turnstile,
)
from app.schemas.user import UserCreate, UserRead, UserUpdate
from app.services.discovery import discovery_embedding_service
from app.services.discovery.discovery_fetch_reaper import reap_stale_running_fetches
from app.services.storage.bucket_initializer import ensure_bucket
from app.services.system.admin_user_service_factory import shared_admin_user_service
from app.services.user import account_deletion_service


async def _on_startup() -> None:
    """Run once at API boot — eager-load the embedding model, then reap
    stale fetches.

    1. Embedding model load — a missing / corrupt fastembed cache fails
       the lifespan before we touch the DB, so the deploy fails loudly
       instead of booting an API whose post-fetch embed task crashes.
    2. Reap stale ``discovery_fetches`` rows from a previous crash so
       the operator's dashboard doesn't show zombie 'running' rows.

    The discovery scheduler is NOT started here. This image runs
    ``uvicorn --workers 2`` and every worker runs this hook, so a
    scheduler here would fire each job once per worker. It runs in the
    dedicated ``scheduler`` service instead — see
    ``app/workers/discovery_scheduler_worker.py``.
    """
    discovery_embedding_service.load_model_eager()

    reaped = await reap_stale_running_fetches()
    if reaped > 0:
        logger.info(
            "discovery_fetch_reaper: reaped %d stale rows on startup", reaped
        )


# Used by /api/version for deploy verification.
STARTUP_TIMESTAMP = datetime.now(timezone.utc).isoformat()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
# Escape CR/LF + ANSI in every interpolated log message, so a request-supplied
# value can never forge a log record (log injection). Applied at the handler
# boundary, so it covers every call site in the process without per-call work.
install_crlf_safe_logging()
quiet_http_client_loggers()
logger = logging.getLogger("app")


lifespan = create_app_lifespan(
    settings=settings,
    audit_config=AUDIT_CONFIG,
    prune_client_errors=client_errors.prune_on_startup,
    prune_daily_usage=build_daily_usage_prune_hook(unit_of_work_factory=unit_of_work),
    init_sentry=init_sentry,
    bucket_init=ensure_bucket,
    anthropic_required=True,
    on_startup=_on_startup,
)


app = FastAPI(
    title="MyJobHunter API",
    lifespan=lifespan,
    root_path=settings.backend_root_path,
    redirect_slashes=False,
    **docs_kwargs(settings.environment),
)

app.add_exception_handler(AiQuotaExceeded, ai_quota_exceeded_handler)
app.add_exception_handler(AiFeaturesNotEnabled, ai_features_not_enabled_handler)

# Innermost, so its 413 still gets CORS headers and an access-log line.
app.add_middleware(JsonBodySurrogateMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.add_middleware(RequestAuditMiddleware, secret_key=settings.secret_key)

# Counts the Claude calls each request makes, so a spent charge is never refunded.
app.add_middleware(ClaudeCallTrackingMiddleware)


# Auth routes — JWT login enforces email verification (returns
# detail="LOGIN_USER_NOT_VERIFIED" when an unverified user tries to log in)
# AND gates /login with the per-IP throttle + account-lockout (PR C3).
_auth_router = fastapi_users.get_auth_router(auth_backend, requires_verification=True)
for _route in _auth_router.routes:
    if getattr(_route, "path", None) == "/login":
        _route.dependencies.append(Depends(check_login_rate_limit))
        _route.dependencies.append(Depends(check_account_not_locked))

app.include_router(
    _auth_router,
    prefix="/auth/jwt",
    tags=["auth"],
)

# Registration: per-network limit, then Turnstile CAPTCHA (PR C1; no-op when the secret is empty).
app.include_router(
    fastapi_users.get_register_router(UserRead, UserCreate),
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_register_rate_limit), Depends(require_turnstile)],
)

# Reset-password router exposes both /forgot-password and /reset-password.
# Only gate /forgot-password — /reset-password is protected by the email-link token.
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

# Email verification routes (PR C4) — /auth/request-verify-token and /auth/verify
app.include_router(
    fastapi_users.get_verify_router(UserRead),
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_email_verify_rate_limit)],
)

# Register account self-service routes BEFORE fastapi-users users router so that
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
app.include_router(health.router, tags=["health"])
app.include_router(profile.router, tags=["profile"])
app.include_router(applications_list.router, tags=["applications"])
app.include_router(applications.router, tags=["applications"])
app.include_router(application_contacts_legacy.router, tags=["applications"])
app.include_router(people.router, tags=["people"])
app.include_router(linkedin_connections.router, tags=["people"])
app.include_router(job_analysis.router, tags=["job_analysis"])
app.include_router(companies.router, tags=["companies"])
app.include_router(integrations.router, tags=["integrations"])
app.include_router(resumes.router, tags=["resumes"])
app.include_router(documents.router)
app.include_router(admin.router)
app.include_router(demo.router)
app.include_router(admin_invites.admin_router)
app.include_router(admin_invites.public_router)
app.include_router(resume_refinement.router)
app.include_router(discover.router)
app.include_router(discover_company.router)

# Shared platform admin router — generic user-management endpoints
# (list/role/activate/deactivate/superuser/stats-users). MJH has no
# app-specific admin endpoints today; if any are added later they
# mount alongside this under the same /admin prefix.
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

# TOTP routes — the /login subroute gets the per-IP throttle (matching the
# guard on /auth/jwt/login). Account lockout is enforced INSIDE
# UserManager.authenticate_password rather than as a route-level dependency,
# because check_account_not_locked consumes a form-encoded
# OAuth2PasswordRequestForm body and the TOTP login endpoint accepts JSON.
app.include_router(totp.router)
app.include_router(mobile_auth.router)
# Errors the phone app and the website report, signed in or not.
app.include_router(client_errors.router)

# Test-only helpers — mounted only when MYJOBHUNTER_ENABLE_TEST_HELPERS=1.
# Used by the E2E suite to put the DB into deterministic states (e.g.
# flipping `is_verified=True`). NEVER enable in production.
check_test_mode_off(
    flag_name="MYJOBHUNTER_ENABLE_TEST_HELPERS",
    flag_is_on=os.environ.get("MYJOBHUNTER_ENABLE_TEST_HELPERS") == "1",
    environment=settings.environment,
    environment_is_explicit=settings.environment_is_explicit,
)
if os.environ.get("MYJOBHUNTER_ENABLE_TEST_HELPERS") == "1":
    from app.api import test_helpers

    app.include_router(test_helpers.router, tags=["_test"])


# Deploy verification — exposes the git commit + boot timestamp so the
# deploy workflow can confirm which commit is live without parsing logs.
# Mirrors apps/mybookkeeper/backend/app/main.py:/api/version. Note that
# this app uses ``root_path="/api"`` so the public path is /api/version.
@app.get("/version")
async def version() -> dict[str, str]:
    return {"commit": GIT_COMMIT, "timestamp": STARTUP_TIMESTAMP}

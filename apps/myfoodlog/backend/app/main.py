"""MyFoodLog FastAPI application.

Single-user app -- the /register route is intentionally NOT mounted.
The operator account is seeded once at boot from SEED_USER_EMAIL +
SEED_USER_PASSWORD_HASH env vars (lifespan -> _on_startup below).

Mirrors apps/myjobhunter/backend/app/main.py for all Tier-1 and Tier-2
patterns (lifespan factory, CORS, audit middleware, JWT login gating,
TOTP routes, admin router, version endpoint).
"""
import logging
from datetime import datetime, timezone

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from platform_shared.api.admin_router import build_admin_router
from platform_shared.core.boot_guards import check_test_mode_off
from platform_shared.core.lifespan import create_app_lifespan
from platform_shared.api.transparency_router import build_transparency_router
from platform_shared.api.users_router import build_users_router
from platform_shared.core.openapi import docs_kwargs
from platform_shared.services.daily_usage_prune_service import build_daily_usage_prune_hook
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.core.logging_safety import install_crlf_safe_logging
from platform_shared.core.request_audit_middleware import RequestAuditMiddleware

from app.api import account, admin, client_errors, dishes, health, media, mobile_auth, places, search, totp, visits
from app.core.version import GIT_COMMIT
from app.core.audit import AUDIT_CONFIG
from app.core.auth import auth_backend, fastapi_users
from app.core.permissions import current_admin, current_strict_superuser
from app.core.config import settings
from app.core.observability import init_sentry
from app.core.rate_limit import (
    check_account_not_locked,
    check_email_verify_rate_limit,
    check_login_rate_limit,
    check_password_reset_rate_limit,
    require_turnstile,
)
from app.schemas.user.user_base import UserCreate, UserRead, UserUpdate  # noqa: F401
from app.db.session import unit_of_work
from app.services.food_log import media_sweep_service
from app.services.osm.osm_http_client import close_osm_http
from app.services.storage.bucket_initializer import ensure_bucket
from app.services.user import account_service
from app.services.system.admin_user_service_factory import shared_admin_user_service
from app.services.user.seed_user_service import (
    SeedUserNotConfiguredError,
    seed_operator_user,
)

STARTUP_TIMESTAMP = datetime.now(timezone.utc).isoformat()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
logger = logging.getLogger("app")

# Escape CR/LF + ANSI in every interpolated log message, so a request-supplied
# value can never forge a log record (log injection). Applied at the handler
# boundary, so it covers every call site in the process without per-call work.
install_crlf_safe_logging()


async def _on_startup() -> None:
    """Seed the single operator user.

    Boot guards:
      - production: SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH required.
      - development: missing vars log WARNING and seed is skipped.
    """
    email = settings.seed_user_email
    hashed_password = settings.seed_user_password_hash

    if not email or not hashed_password:
        if settings.environment == "production":
            raise SeedUserNotConfiguredError(
                "SEED_USER_EMAIL and SEED_USER_PASSWORD_HASH must be set in "
                "production. See apps/myfoodlog/backend/.env.docker.example."
            )
        logger.warning(
            "_on_startup: SEED_USER_EMAIL or SEED_USER_PASSWORD_HASH is empty "
            "-- skipping seed in non-production environment."
        )
        return

    await seed_operator_user(email, hashed_password)


async def _on_startup_hook() -> None:
    await _on_startup()
    # MinIO isn't part of a boot check that skips it, and so neither is the sweep.
    if not settings.minio_skip_startup_check:
        media_sweep_service.start_background_sweep()


async def _on_shutdown() -> None:
    await media_sweep_service.stop_background_sweep()
    await close_osm_http()


lifespan = create_app_lifespan(
    settings=settings,
    audit_config=AUDIT_CONFIG,
    init_sentry=init_sentry,
    bucket_init=ensure_bucket,
    # Set True if the app calls Claude (BaseAppSettings already declares
    # anthropic_api_key; set it in .env.docker): production then refuses to boot
    # without the key.
    anthropic_required=False,
    prune_client_errors=client_errors.prune_on_startup,
    prune_daily_usage=build_daily_usage_prune_hook(unit_of_work_factory=unit_of_work),
    on_startup=_on_startup_hook,
    on_shutdown=_on_shutdown,
)


app = FastAPI(
    title="MyFoodLog API",
    lifespan=lifespan,
    root_path=settings.backend_root_path,
    redirect_slashes=False,
    **docs_kwargs(settings.environment),
)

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


# Auth routes -- JWT login enforces email verification AND gates /login with
# the per-IP throttle + account-lockout.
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

# Single-user -- registration route is NOT mounted.
# The /auth/register endpoint is deliberately absent. The seed_operator_user
# service creates the operator account at boot time from env vars.

# Reset-password router -- only /forgot-password gets Turnstile CAPTCHA.
# /reset-password is protected by the email-link token.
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

# Email verification routes -- /auth/request-verify-token and /auth/verify
app.include_router(
    fastapi_users.get_verify_router(UserRead),
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_email_verify_rate_limit)],
)

# Register account self-service routes BEFORE the fastapi-users users router
# so that DELETE /users/me is matched here rather than by DELETE /users/{id}.
app.include_router(account.router)

app.include_router(
    build_users_router(
        fastapi_users=fastapi_users,
        user_read=UserRead,
        user_update=UserUpdate,
        current_strict_superuser=current_strict_superuser,
        prepare_deletion=account_service.prepare_deletion,
    ),
    prefix="/users",
    tags=["users"],
)

# Platform health + app admin routes
app.include_router(health.router, tags=["health"])
app.include_router(admin.router)

# Shared platform admin router -- generic user-management endpoints
# (list/role/activate/deactivate/superuser/stats-users).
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

# TOTP routes -- /auth/totp/login gets the per-IP throttle.
app.include_router(totp.router)
app.include_router(mobile_auth.router)

# Errors the website (and a phone app, once there is one) reports, signed in or not.
app.include_router(client_errors.router)

# The food log: every route needs the signed-in user.
app.include_router(places.router)
app.include_router(visits.router)
app.include_router(dishes.router)
app.include_router(media.router)
app.include_router(search.router)


# Test helpers -- only mounted when APP_ENABLE_TEST_HELPERS=1.
# Provides rate-limit reset for E2E tests.
# Never set this flag in production.
check_test_mode_off(
    flag_name="APP_ENABLE_TEST_HELPERS",
    flag_is_on=settings.app_enable_test_helpers,
    environment=settings.environment,
    environment_is_explicit=settings.environment_is_explicit,
)
if settings.app_enable_test_helpers:
    from app.test_helpers.router import router as _test_helpers_router
    app.include_router(_test_helpers_router)

# Deploy verification -- exposes the git commit + boot timestamp so the
# deploy workflow can confirm which commit is live without parsing logs.
# Note: the app is served under ``settings.backend_root_path`` (/api), so the public path is /api/version.
@app.get("/version")
async def version() -> dict[str, str]:
    return {"commit": GIT_COMMIT, "timestamp": STARTUP_TIMESTAMP}

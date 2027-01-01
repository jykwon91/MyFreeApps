"""MyLanguageTutor FastAPI application.

Multi-user app -- public registration is mounted (rate-limited +
Turnstile). The platform-admin account is seeded at boot from
SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD_HASH env vars via the shared
seed_admin lifespan hook (platform_shared.services.seed_admin_service);
the address is reserved from public registration.

Mirrors apps/myjobhunter/backend/app/main.py for all Tier-1 and Tier-2
patterns (lifespan factory, CORS, audit middleware, JWT login gating,
TOTP routes, admin router, version endpoint).
"""
import logging
from datetime import datetime, timezone

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from platform_shared.core.boot_guards import check_test_mode_off
from platform_shared.core.lifespan import create_app_lifespan
from platform_shared.core.openapi import docs_kwargs
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.core.logging_safety import install_crlf_safe_logging
from platform_shared.api.admin_router import build_admin_router
from platform_shared.api.transparency_router import build_transparency_router
from platform_shared.api.users_router import build_users_router
from platform_shared.services.seed_admin_service import build_seed_admin_hook
from platform_shared.core.request_audit_middleware import RequestAuditMiddleware
from platform_shared.services.daily_usage_prune_service import build_daily_usage_prune_hook

from app.api import account, admin, catalog, client_errors, health, data_retention, mobile_auth, feedback, profile, sessions, totp, turns, usage
from app.core.audit import AUDIT_CONFIG
from app.core.auth import auth_backend, fastapi_users
from app.core.permissions import current_admin, current_strict_superuser
from app.core.config import settings
from app.core.version import GIT_COMMIT
from app.core.rate_limit import (
    check_account_not_locked,
    check_email_verify_rate_limit,
    check_login_rate_limit,
    check_password_reset_rate_limit,
    check_register_rate_limit,
    require_turnstile,
)
from app.db.session import unit_of_work
from app.models.user.user import User
from app.schemas.user.user_base import UserCreate, UserRead, UserUpdate  # noqa: F401
from app.services.storage.bucket_initializer import ensure_bucket
from app.services.system.admin_user_service_factory import shared_admin_user_service
from app.services.tutor.claude_client import install_client
from app.services.tutor.retention_loop import start_retention_loop, stop_retention_loop
from app.services.user import account_deletion_service
from app.test_helpers.fake_claude import build_e2e_fake_claude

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


lifespan = create_app_lifespan(
    settings=settings,
    audit_config=AUDIT_CONFIG,
    prune_client_errors=client_errors.prune_on_startup,
    prune_daily_usage=build_daily_usage_prune_hook(unit_of_work_factory=unit_of_work),
    bucket_init=ensure_bucket,
    # The whole app is the tutor: booting without a key is a broken deploy,
    # not a degraded mode. (LTUTOR_GLOBAL_DAILY_UNITS=0 is the deliberate off switch.)
    anthropic_required=True,
    # Boot-seeded platform admin (SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD_HASH).
    # required=True: production refuses to boot while the vars are blank —
    # same fail-loud posture as the email/turnstile guards. The deploy
    # contract expects the admin to exist (seed-env --check enforces the
    # vars before first deploy).
    seed_admin=build_seed_admin_hook(
        settings=settings,
        unit_of_work=unit_of_work,
        user_model=User,
        required=True,
    ),
    on_startup=start_retention_loop,
    on_shutdown=stop_retention_loop,
)


app = FastAPI(
    title="MyLanguageTutor API",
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

# Public registration (multi-user). Rate-limited per IP; Turnstile CAPTCHA
# enforced when configured (require_turnstile is a no-op in dev/CI where the
# secret key is empty). HIBP breach-check + email verification are handled by
# the shared user manager (app/core/auth.py) on register.
app.include_router(
    fastapi_users.get_register_router(UserRead, UserCreate),
    prefix="/auth",
    tags=["auth"],
    dependencies=[Depends(check_register_rate_limit), Depends(require_turnstile)],
)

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
        prepare_deletion=account_deletion_service.prepare_deletion,
    ),
    prefix="/users",
    tags=["users"],
)

# Platform health + app admin routes
app.include_router(health.router, tags=["health"])
app.include_router(admin.router)

# App-specific domain routes (MyLanguageTutor). Each router attaches
# current_active_user (active + verified) at the router level.
app.include_router(catalog.languages_router)
app.include_router(catalog.scenarios_router)
app.include_router(sessions.router)
app.include_router(turns.router)
app.include_router(feedback.router)
app.include_router(data_retention.router)
app.include_router(profile.router)
app.include_router(usage.router)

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
# Errors the phone app and the website report, signed in or not.
app.include_router(client_errors.router)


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

# A scripted fake instead of Claude, for the full-stack browser tests. Same guard, same rule.
check_test_mode_off(
    flag_name="APP_FAKE_CLAUDE",
    flag_is_on=settings.app_fake_claude,
    environment=settings.environment,
    environment_is_explicit=settings.environment_is_explicit,
)
if settings.app_fake_claude:
    install_client(build_e2e_fake_claude())

# Deploy verification -- exposes the git commit + boot timestamp so the
# deploy workflow can confirm which commit is live without parsing logs.
# Note: this app uses ``root_path="/api"`` so the public path is /api/version.
@app.get("/version")
async def version() -> dict[str, str]:
    return {"commit": GIT_COMMIT, "timestamp": STARTUP_TIMESTAMP}

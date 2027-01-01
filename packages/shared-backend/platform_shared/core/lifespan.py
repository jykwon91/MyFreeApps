"""FastAPI lifespan factory — Tier-1 platform extraction culmination.

The pre-extraction pattern: every app's main.py opened with a hand-rolled
asynccontextmanager that called the same boot guards in the same order:
init_sentry → check_turnstile → check_email → register_audit_listeners →
ensure_bucket → app-specific. This was the exact drift surface the
Tier-1 extraction series (PRs #290-#294) was built to remove — every
copy of the lifespan was an opportunity to forget a guard or run them
in the wrong order.

This factory composes the boot guards in the canonical order and lets
each app provide ONLY its app-specific bits via callable hooks. Apps'
main.py shrinks from ~30 lifespan lines to a single ``create_app_lifespan(...)``
call.

Boot order (rationale documented inline below):

  1. init_sentry()                — first (if wired), so any boot-guard
                                    failure is captured as a Sentry event.
                                    Optional — apps that don't need error
                                    monitoring omit it (see init_sentry arg)
  2. check_turnstile_configured() — fail loud on missing CAPTCHA in prod
  3. check_email_configured()     — fail loud on a missing SMTP host or
                                    creds, non-ASCII creds, or console
                                    mode in prod
  4. register_audit_listeners()   — verify the app's AuditConfig (shared
                                    baseline present, every name real) and wire
                                    the SQLAlchemy listener before any
                                    request handler can write
  5. bucket_init()                — verify MinIO reachable; refuse to
                                    boot if storage missing
  6. prune_client_errors()        — optional: delete the error reports
                                    past retention, in bounded batches, so a
                                    table nothing pruned for a while catches up
  7. prune_daily_usage()          — optional: delete daily_usage_counters rows
                                    past retention (apps with a daily quota)
  8. seed_admin()                 — optional platform-admin seed for
                                    multi-user apps (see
                                    platform_shared.services.seed_admin_service);
                                    runs after register_audit_listeners
                                    so the seed's DB writes are audited
  9. extra_startup()              — app-specific (e.g. MBK spawns the
                                    upload worker; MJH has nothing yet)
 10. yield                        — app handles requests
 11. drain tracked background tasks (bounded)
 12. extra_shutdown()             — app-specific cleanup (e.g. cancel
                                    the upload worker task)

Usage:

    from platform_shared.core.lifespan import create_app_lifespan

    from app.core.config import settings
    from app.services.storage.bucket_initializer import ensure_bucket

    from app.core.audit import AUDIT_CONFIG

    lifespan = create_app_lifespan(
        settings=settings,
        audit_config=AUDIT_CONFIG,
        bucket_init=ensure_bucket,
    )

    app = FastAPI(title="MyJobHunter API", lifespan=lifespan)

    # Or with app-specific startup/shutdown:
    async def _on_startup():
        ...

    async def _on_shutdown():
        ...

    lifespan = create_app_lifespan(
        settings=settings,
        audit_config=AUDIT_CONFIG,
        bucket_init=ensure_bucket,
        on_startup=_on_startup,
        on_shutdown=_on_shutdown,
    )
"""
from __future__ import annotations

import inspect
from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Any, Protocol

from fastapi import FastAPI

from platform_shared.core.audit import (
    register_audit_listeners,
    registered_audit_config,
    verify_audit_baseline,
)
from platform_shared.core.audit_config import AuditConfig
from platform_shared.core.boot_guards import (
    check_email_configured,
    check_extraction_configured,
    check_sms_configured,
    check_transparency_configured,
    check_turnstile_configured,
)
from platform_shared.core.secret_path_registry import register_secret_path_routes
from platform_shared.core.tracked_task import drain_tracked_at_shutdown
from platform_shared.services.email_backend import EmailBackend


class _SettingsProtocol(Protocol):
    """The Settings shape this factory needs.

    BaseAppSettings (and any subclass) satisfies this contract. Using
    a Protocol instead of a hard import keeps platform_shared.core.lifespan
    orthogonal to platform_shared.core.settings — the factory works with
    any object that exposes these fields.
    """

    sentry_dsn: str
    environment: str
    turnstile_secret_key: str
    email_backend: EmailBackend
    smtp_host: str
    smtp_user: str
    smtp_password: str
    sms_backend: str
    twilio_account_sid: str
    twilio_auth_token: str
    twilio_from_number: str
    transparency_primary: bool
    kofi_verification_token: str
    anthropic_api_key: str


# init_sentry needs to be passed in as a callable rather than imported,
# because each app has a thin wrapper (app.core.observability) that
# binds settings.sentry_dsn / settings.environment internally — see
# PR #291. Apps pass that wrapper into the factory.
InitSentryFn = Callable[[], None]
BucketInitFn = Callable[[], None]
LifecycleHook = Callable[[], Awaitable[None] | None]


async def _run_hook(hook: LifecycleHook) -> None:
    result = hook()
    if inspect.isawaitable(result):
        await result


def create_app_lifespan(
    *,
    settings: _SettingsProtocol,
    audit_config: AuditConfig | None = None,
    init_sentry: InitSentryFn | None = None,
    bucket_init: BucketInitFn = lambda: None,
    turnstile_required: bool = True,
    email_required: bool = True,
    sms_required: bool = False,
    sms_optional: bool = False,
    anthropic_required: bool = False,
    prune_client_errors: LifecycleHook | None = None,
    prune_daily_usage: LifecycleHook | None = None,
    seed_admin: LifecycleHook | None = None,
    on_startup: LifecycleHook | None = None,
    on_shutdown: LifecycleHook | None = None,
) -> Callable[[FastAPI], Any]:
    """Build a FastAPI lifespan asynccontextmanager that runs the canonical
    boot sequence + the app-provided hooks.

    Args:
        settings: An object exposing the BaseAppSettings shape — used to
            thread the environment, the Sentry DSN and each guarded
            setting (Turnstile, email, SMS, transparency) through the
            boot guards.
        audit_config: The app's ``AUDIT_CONFIG`` from ``app/core/audit.py``
            — what the audit listener masks and skips. Every app passes it
            (tests/test_conformance_boot_guards.py enforces this). None is the
            legacy path for MGA only: the configuration is read from the
            import-time registry (``registered_audit_config``), which
            refuses to boot when nothing was registered. Either way boot
            fails if the configuration leaves out the shared baseline
            (``verify_audit_baseline``).
        init_sentry: Optional. The app's wrapper around
            platform_shared.core.observability.init_sentry, binding its
            own settings.sentry_dsn / settings.environment internally so
            callers here don't thread them. Defaults to None — apps that
            don't need error monitoring (e.g. single-user casual apps)
            omit it and the Sentry init is skipped entirely. Mirrors the
            bucket_init opt-out shape; the SENTRY_EXEMPT allowlist in
            tests/test_conformance_boot_guards.py records which apps opt out.
        bucket_init: Optional callable that verifies MinIO bucket
            existence at startup. Defaults to a no-op for apps that
            don't use object storage. Most apps pass their
            ``services.storage.bucket_initializer.ensure_bucket``.
        turnstile_required: When True (default), the lifespan runs
            ``check_turnstile_configured()`` so the app fails loud in
            production if the CAPTCHA secret is missing. Set False for an
            app/mode that mounts no CAPTCHA-protected form (e.g. MGA's
            serve_only public-read deployment has no auth, so no
            forgot-password Turnstile widget). MBK / MJH leave this True.
        email_required: When True (default), the lifespan runs
            ``check_email_configured()`` so the app fails loud in
            production if the SMTP host or creds are missing, the creds
            aren't ASCII, or console mode is set. Set
            False for an app/mode that has no verify or reset email (MGA's
            serve_only deployment; its one email, the two-step-turned-off
            notice, logs an ERROR if it can't be sent). MBK / MJH leave this
            True.
        sms_required: When True, the lifespan also runs
            ``check_sms_configured()`` so the app fails loud in
            production if Twilio credentials are missing or console mode
            is set (mypizzatracker's ready-texts). Apps that never text
            users leave this False.
        sms_optional: For an app whose texts are a feature the
            deployment may leave off (MBK's rent reminders): the guard
            accepts ``SMS_BACKEND=console`` (texts off) but still fails
            loud on an unknown backend or an incomplete Twilio setup.
            Ignored when ``sms_required`` is True.
        anthropic_required: When True, the lifespan runs
            ``check_extraction_configured()`` so the app fails loud in
            production if ``ANTHROPIC_API_KEY`` is empty. Set it for an app
            whose features call Claude and should not boot without a key
            (MBK, MJH, MyLanguageTutor); MGA passes ``settings.enable_classifier``.
            An app where Claude is an optional add-on that degrades to a 503
            (MyRecipes) or that never calls Claude (MyPizzaTracker) passes
            False. tests/test_conformance_boot_guards.py makes every app state which.
        prune_client_errors: Optional. The hook from
            ``client_error_report_service.build_client_error_prune_hook`` for an
            app that mounts ``POST /errors`` (its ``app/api/client_errors.py``
            exports it as ``prune_on_startup``). Runs after the bucket check.
        prune_daily_usage: Optional. The hook from
            ``daily_usage_prune_service.build_daily_usage_prune_hook`` for an
            app that keeps ``daily_usage_counters`` (every ``daily_quota_repo``
            user). Runs right after ``prune_client_errors``.
        seed_admin: Optional async or sync callable that seeds the
            platform-admin account for multi-user apps — build it with
            ``platform_shared.services.seed_admin_service.build_seed_admin_hook``.
            Runs AFTER ``register_audit_listeners`` (so the seed's DB
            writes are audited) and BEFORE ``on_startup``. Default None
            (single-user apps keep their own SEED_USER_* path; apps
            that never adopted the standard are unaffected).
        on_startup: Optional async or sync callable invoked AFTER all
            shared boot steps but BEFORE the lifespan yields. Use for
            app-specific work like spawning background tasks.
        on_shutdown: Optional async or sync callable invoked AFTER the
            lifespan yields. Use for app-specific cleanup.

    Returns:
        A callable that takes a FastAPI app and returns an async
        context manager — the shape FastAPI's ``lifespan=`` parameter
        expects.
    """

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
        # 1. Sentry first (if the app wired it) — so any boot-guard
        #    failure below is captured as a Sentry event with the full
        #    traceback. Apps that don't need error monitoring (e.g.
        #    single-user casual apps) pass no init_sentry; skipped here.
        #    The routes with a secret in their path are registered right
        #    after, so Sentry's hooks can scrub them (see sentry_path_scrubbing).
        if init_sentry is not None:
            init_sentry()
            register_secret_path_routes(app)

        # 2. Boot guards — fail loud in non-dev environments. Each
        #    raises a subclass of RuntimeError that crashes the
        #    lifespan and fails the deploy's health check. Nothing
        #    rolls back (see boot_guards' module docstring).
        if turnstile_required:
            check_turnstile_configured(
                turnstile_secret_key=settings.turnstile_secret_key,
                environment=settings.environment,
            )
        if email_required:
            check_email_configured(
                email_backend=settings.email_backend,
                smtp_host=settings.smtp_host,
                smtp_user=settings.smtp_user,
                smtp_password=settings.smtp_password,
                environment=settings.environment,
            )
        if sms_required or sms_optional:
            check_sms_configured(
                sms_backend=settings.sms_backend,
                twilio_account_sid=settings.twilio_account_sid,
                twilio_auth_token=settings.twilio_auth_token,
                twilio_from_number=settings.twilio_from_number,
                environment=settings.environment,
                console_allowed=not sms_required,
            )
        if anthropic_required:
            check_extraction_configured(
                anthropic_api_key=settings.anthropic_api_key,
                environment=settings.environment,
            )
        # Transparency writer guard — self-gating: a no-op unless this app is
        # the primary (the single Ko-fi webhook receiver) in a non-dev env.
        # Every app calls it; only a misconfigured primary fails to boot.
        check_transparency_configured(
            transparency_primary=settings.transparency_primary,
            kofi_verification_token=settings.kofi_verification_token,
            environment=settings.environment,
        )

        # 3. Side-effect inits — wire SQLAlchemy listeners before any
        #    request handler can run a write, and verify MinIO is
        #    reachable.
        config = audit_config if audit_config is not None else registered_audit_config()
        verify_audit_baseline(config)
        register_audit_listeners(config)
        bucket_init()
        if prune_client_errors is not None:
            await _run_hook(prune_client_errors)
        if prune_daily_usage is not None:
            await _run_hook(prune_daily_usage)

        # 4. Platform-admin seed (multi-user apps) — after the audit
        #    listeners so the seed's own DB writes are audited, before
        #    the app-specific startup hook.
        if seed_admin is not None:
            await _run_hook(seed_admin)

        # 5. App-specific startup hook (workers, cron registration, etc.)
        if on_startup is not None:
            await _run_hook(on_startup)

        try:
            yield
        finally:
            # 6. Let in-flight tracked background work (reset emails) finish
            # while the DB pool is still up; log what cannot finish in time.
            await drain_tracked_at_shutdown()

            # 7. App-specific shutdown hook
            if on_shutdown is not None:
                await _run_hook(on_shutdown)

    return lifespan

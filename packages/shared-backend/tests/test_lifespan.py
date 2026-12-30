"""Unit tests for platform_shared.core.lifespan.create_app_lifespan."""

from __future__ import annotations

import asyncio
import logging
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration

from platform_shared.core.audit import (
    AuditConfigurationError,
    register_sensitive_fields,
    register_skip_tables,
)
from platform_shared.core.audit_baseline_constants import (
    AUDIT_BASELINE_SENSITIVE_FIELDS,
    AUDIT_BASELINE_SKIP_TABLES,
)
from platform_shared.core.audit_config import AuditConfig
from platform_shared.core.boot_guards import (
    EmailNotConfiguredError,
    SmsNotConfiguredError,
    TransparencyNotConfiguredError,
    TurnstileNotConfiguredError,
)
from platform_shared.core.lifespan import create_app_lifespan
from platform_shared.core.secret_path_registry import register_secret_path_routes
from platform_shared.core.tracked_task import drain_tracked, spawn_tracked
from platform_shared.extraction.errors import ExtractionNotConfiguredError
from tests.sentry_capture import captured_sentry, sent_bytes


def _settings(
    *,
    environment: str = "development",
    sentry_dsn: str = "",
    turnstile_secret_key: str = "",
    email_backend: str = "console",
    smtp_host: str = "smtp.example.com",
    smtp_user: str = "",
    smtp_password: str = "",
    sms_backend: str = "console",
    twilio_account_sid: str = "",
    twilio_auth_token: str = "",
    twilio_from_number: str = "",
    transparency_primary: bool = False,
    kofi_verification_token: str = "",
    anthropic_api_key: str = "",
) -> SimpleNamespace:
    """Build a settings-like namespace for tests."""
    return SimpleNamespace(
        environment=environment,
        sentry_dsn=sentry_dsn,
        turnstile_secret_key=turnstile_secret_key,
        email_backend=email_backend,
        smtp_host=smtp_host,
        smtp_user=smtp_user,
        smtp_password=smtp_password,
        sms_backend=sms_backend,
        twilio_account_sid=twilio_account_sid,
        twilio_auth_token=twilio_auth_token,
        twilio_from_number=twilio_from_number,
        transparency_primary=transparency_primary,
        kofi_verification_token=kofi_verification_token,
        anthropic_api_key=anthropic_api_key,
    )


# The shared baseline and nothing else: the lifespan refuses a configuration
# without it. The shared Base has no user table to verify the names against,
# so every test below stubs the listener itself.
_AUDIT_CONFIG = AuditConfig(
    sensitive_fields=AUDIT_BASELINE_SENSITIVE_FIELDS,
    skip_tables=AUDIT_BASELINE_SKIP_TABLES,
    skip_fields=frozenset(),
)


@pytest.fixture
def app() -> FastAPI:
    return FastAPI()


class TestBootSequenceOrder:
    """The factory must call boot steps in the canonical order."""

    @pytest.mark.asyncio
    async def test_calls_in_correct_order(self, app: FastAPI, monkeypatch) -> None:
        order: list[str] = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            lambda _config: order.append("audit"),
        )

        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=lambda: order.append("sentry"),
            bucket_init=lambda: order.append("bucket"),
            on_startup=lambda: order.append("startup"),
            on_shutdown=lambda: order.append("shutdown"),
        )

        async with lifespan(app):
            order.append("yielded")

        assert order == ["sentry", "audit", "bucket", "startup", "yielded", "shutdown"]

    @pytest.mark.asyncio
    async def test_client_error_prune_runs_after_the_bucket_check(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """The prune needs the DB and the audit listeners up, and runs before the app's own startup."""
        order: list[str] = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            lambda _config: order.append("audit"),
        )

        async def _prune() -> None:
            order.append("prune_client_errors")

        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=lambda: order.append("sentry"),
            bucket_init=lambda: order.append("bucket"),
            prune_client_errors=_prune,
            seed_admin=lambda: order.append("seed_admin"),
            on_startup=lambda: order.append("startup"),
        )

        async with lifespan(app):
            pass

        assert order == ["sentry", "audit", "bucket", "prune_client_errors", "seed_admin", "startup"]

    @pytest.mark.asyncio
    async def test_daily_usage_prune_runs_after_the_client_error_prune(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        order: list[str] = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            lambda _config: order.append("audit"),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=lambda: order.append("sentry"),
            bucket_init=lambda: order.append("bucket"),
            prune_client_errors=lambda: order.append("prune_client_errors"),
            prune_daily_usage=lambda: order.append("prune_daily_usage"),
            on_startup=lambda: order.append("startup"),
        )

        async with lifespan(app):
            pass

        assert order == ["sentry", "audit", "bucket", "prune_client_errors", "prune_daily_usage", "startup"]

    @pytest.mark.asyncio
    async def test_seed_admin_runs_after_audit_before_startup(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """seed_admin writes user rows — it must run after the audit
        listeners are registered and before the app-specific startup hook."""
        order: list[str] = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            lambda _config: order.append("audit"),
        )

        async def _seed() -> None:
            order.append("seed_admin")

        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=lambda: order.append("sentry"),
            bucket_init=lambda: order.append("bucket"),
            seed_admin=_seed,
            on_startup=lambda: order.append("startup"),
        )

        async with lifespan(app):
            pass

        assert order == ["sentry", "audit", "bucket", "seed_admin", "startup"]

    @pytest.mark.asyncio
    async def test_seed_admin_defaults_to_none_and_is_skipped(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Apps that never adopted the standard are unaffected."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_seed_admin_failure_aborts_boot(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """A raising seed hook (e.g. SeedAdminNotConfiguredError in prod)
        must crash the lifespan so the deploy healthcheck fails."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )

        async def _seed() -> None:
            raise RuntimeError("SEED_ADMIN_* not configured")

        started = []
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
            seed_admin=_seed,
            on_startup=lambda: started.append("startup"),
        )
        with pytest.raises(RuntimeError, match="SEED_ADMIN"):
            async with lifespan(app):
                pass
        assert started == []


class TestBootGuardsRunWithSettings:
    """The factory must thread settings into the boot guards correctly."""

    @pytest.mark.asyncio
    async def test_production_with_no_turnstile_raises(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="",  # missing
                email_backend="smtp",
                smtp_user="x",
                smtp_password="y" * 16,
            ),
            init_sentry=MagicMock(),
        )
        with pytest.raises(TurnstileNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_production_without_an_smtp_host_raises(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_host="",
                smtp_user="u",
                smtp_password="p" * 16,
            ),
            init_sentry=MagicMock(),
        )
        with pytest.raises(EmailNotConfiguredError, match=r"Not set: SMTP_HOST\."):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_production_with_console_email_raises(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="console",
            ),
            init_sentry=MagicMock(),
        )
        with pytest.raises(EmailNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_dev_environment_passes_with_empty_creds(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(environment="development"),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass


class TestSentryFirst:
    """init_sentry must run BEFORE the boot guards so guard failures get
    captured."""

    @pytest.mark.asyncio
    async def test_sentry_runs_before_turnstile_failure(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        sentry_called = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )

        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="",  # will raise
                email_backend="smtp",
                smtp_user="x",
                smtp_password="y" * 16,
            ),
            init_sentry=lambda: sentry_called.append("sentry"),
        )
        with pytest.raises(TurnstileNotConfiguredError):
            async with lifespan(app):
                pass
        assert sentry_called == ["sentry"]


class TestInitSentryOptional:
    """init_sentry defaults to None. Apps that opt out of Sentry (see
    _SENTRY_EXEMPT in tests/test_conformance_boot_guards.py) omit it entirely;
    the Sentry init is skipped without weakening the other boot guards.
    Mirrors the bucket_init default-noop opt-out shape."""

    @pytest.mark.asyncio
    async def test_omitted_init_sentry_boots_in_production(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """A prod app with valid turnstile/email but NO init_sentry wired
        must boot cleanly — this is the MGA opt-out scenario."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="",  # no DSN, and init_sentry omitted below
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
            ),
            # init_sentry intentionally omitted (defaults to None)
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_opting_out_of_sentry_does_not_weaken_other_guards(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Omitting init_sentry must NOT skip the email/turnstile guards —
        a Sentry opt-out is not a license to boot misconfigured in prod."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                turnstile_secret_key="present",
                email_backend="console",  # invalid in prod → must raise
            ),
            # init_sentry omitted
        )
        with pytest.raises(EmailNotConfiguredError):
            async with lifespan(app):
                pass


class TestOptionalHooks:
    """on_startup and on_shutdown are optional; sync and async both supported."""

    @pytest.mark.asyncio
    async def test_no_hooks_provided(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_sync_startup_hook_runs(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        called = []
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
            on_startup=lambda: called.append("startup"),
        )
        async with lifespan(app):
            pass
        assert called == ["startup"]

    @pytest.mark.asyncio
    async def test_async_startup_hook_runs(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        called = []

        async def _async_startup() -> None:
            called.append("async-startup")

        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
            on_startup=_async_startup,
        )
        async with lifespan(app):
            pass
        assert called == ["async-startup"]

    @pytest.mark.asyncio
    async def test_shutdown_runs_even_on_yield_exception(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        called = []
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
            on_shutdown=lambda: called.append("shutdown"),
        )
        with pytest.raises(RuntimeError):
            async with lifespan(app):
                raise RuntimeError("boom")
        assert called == ["shutdown"]


class TestBucketInit:
    """bucket_init is optional but commonly provided."""

    @pytest.mark.asyncio
    async def test_default_bucket_init_is_noop(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        # No bucket_init provided — should not raise
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_bucket_init_called(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        bucket_called = []
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=MagicMock(),
            bucket_init=lambda: bucket_called.append("bucket"),
        )
        async with lifespan(app):
            pass
        assert bucket_called == ["bucket"]


class TestAnthropicRequired:
    """anthropic_required=True gates the check_extraction_configured guard."""

    @staticmethod
    def _prod_settings(anthropic_api_key: str) -> SimpleNamespace:
        return _settings(
            environment="production",
            sentry_dsn="https://x@y/1",
            turnstile_secret_key="present",
            email_backend="smtp",
            smtp_user="u",
            smtp_password="p" * 16,
            anthropic_api_key=anthropic_api_key,
        )

    @pytest.mark.asyncio
    async def test_default_does_not_require_a_key(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG, settings=self._prod_settings(""), init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_required_without_a_key_refuses_to_boot_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG, settings=self._prod_settings(""),
            init_sentry=MagicMock(), anthropic_required=True,
        )
        with pytest.raises(ExtractionNotConfiguredError, match="ANTHROPIC_API_KEY"):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_required_with_a_key_boots(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG, settings=self._prod_settings("sk-test"),
            init_sentry=MagicMock(), anthropic_required=True,
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_required_in_dev_without_a_key_boots(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG, settings=_settings(), anthropic_required=True,
        )
        async with lifespan(app):
            pass


class TestSmsRequired:
    """sms_required=True gates the check_sms_configured guard."""

    @pytest.mark.asyncio
    async def test_default_sms_not_required_passes_in_prod_without_twilio(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Apps that never SMS (default) don't need Twilio creds even in prod."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
            ),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_sms_required_with_empty_twilio_creds_raises_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
                sms_backend="twilio",
                # twilio creds intentionally empty
            ),
            init_sentry=MagicMock(),
            sms_required=True,
        )
        with pytest.raises(SmsNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_sms_required_with_full_twilio_creds_passes(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
                sms_backend="twilio",
                twilio_account_sid="AC1",
                twilio_auth_token="t",
                twilio_from_number="+15551234567",
            ),
            init_sentry=MagicMock(),
            sms_required=True,
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_sms_required_in_dev_with_empty_creds_passes(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Dev/test envs don't need Twilio creds even with sms_required=True."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(environment="development"),
            init_sentry=MagicMock(),
            sms_required=True,
        )
        async with lifespan(app):
            pass


class TestSmsOptional:
    """sms_optional=True: console means texts are off, but Twilio must be complete."""

    @staticmethod
    def _prod(**sms) -> SimpleNamespace:
        return _settings(
            environment="production",
            sentry_dsn="https://x@y/1",
            turnstile_secret_key="present",
            email_backend="smtp",
            smtp_user="u",
            smtp_password="p" * 16,
            **sms,
        )

    @pytest.mark.asyncio
    async def test_console_boots_in_prod(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners", MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=self._prod(sms_backend="console"),
            init_sentry=MagicMock(),
            sms_optional=True,
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_incomplete_twilio_fails_in_prod(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners", MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=self._prod(sms_backend="twilio", twilio_account_sid="AC1"),
            init_sentry=MagicMock(),
            sms_optional=True,
        )
        with pytest.raises(SmsNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_unknown_backend_fails_in_prod(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners", MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=self._prod(sms_backend="httpsms"),
            init_sentry=MagicMock(),
            sms_optional=True,
        )
        with pytest.raises(SmsNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_required_wins_over_optional(self, app: FastAPI, monkeypatch) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners", MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=self._prod(sms_backend="console"),
            init_sentry=MagicMock(),
            sms_required=True,
            sms_optional=True,
        )
        with pytest.raises(SmsNotConfiguredError):
            async with lifespan(app):
                pass


class TestTurnstileEmailRequiredFlags:
    """turnstile_required / email_required default True (MBK / MJH unchanged).
    Setting either False skips the corresponding boot guard — the MGA
    serve_only mode, which mounts no auth and therefore has no CAPTCHA form
    and sends no transactional email, so those creds aren't needed in prod."""

    @pytest.mark.asyncio
    async def test_default_turnstile_required_raises_in_prod_without_key(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Default True keeps the canonical fail-loud behavior."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                turnstile_secret_key="",  # missing
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
            ),
            init_sentry=MagicMock(),
        )
        with pytest.raises(TurnstileNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_turnstile_not_required_skips_guard_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """turnstile_required=False must NOT raise even in prod with no key."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                turnstile_secret_key="",  # missing — but not required
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
            ),
            init_sentry=MagicMock(),
            turnstile_required=False,
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_default_email_required_raises_in_prod_with_console(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Default True keeps the canonical fail-loud behavior."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                turnstile_secret_key="present",
                email_backend="console",  # invalid in prod
            ),
            init_sentry=MagicMock(),
        )
        with pytest.raises(EmailNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_email_not_required_skips_guard_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """email_required=False must NOT raise even in prod with console mode."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                turnstile_secret_key="present",
                email_backend="console",  # invalid in prod — but not required
            ),
            init_sentry=MagicMock(),
            email_required=False,
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_both_disabled_serve_only_boots_in_prod_with_empty_auth_env(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """The full MGA serve_only scenario: production, no turnstile key, no
        SMTP creds, console email — both guards disabled, boots clean."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                turnstile_secret_key="",
                email_backend="console",
                smtp_user="",
                smtp_password="",
            ),
            init_sentry=MagicMock(),
            turnstile_required=False,
            email_required=False,
        )
        async with lifespan(app):
            pass


class TestTransparencyGuard:
    """The factory always runs check_transparency_configured; it self-gates so
    it only fails a misconfigured PRIMARY writer in a non-dev environment."""

    @pytest.mark.asyncio
    async def test_primary_without_kofi_token_raises_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
                transparency_primary=True,
                kofi_verification_token="",  # missing → must raise
            ),
            init_sentry=MagicMock(),
        )
        with pytest.raises(TransparencyNotConfiguredError):
            async with lifespan(app):
                pass

    @pytest.mark.asyncio
    async def test_primary_with_kofi_token_passes_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
                transparency_primary=True,
                kofi_verification_token="kofi-secret",
            ),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass

    @pytest.mark.asyncio
    async def test_non_primary_without_token_passes_in_prod(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """Read-only apps (default) never need the Ko-fi token."""
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners",
            MagicMock(),
        )
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(
                environment="production",
                sentry_dsn="https://x@y/1",
                turnstile_secret_key="present",
                email_backend="smtp",
                smtp_user="u",
                smtp_password="p" * 16,
                # transparency_primary defaults False
            ),
            init_sentry=MagicMock(),
        )
        async with lifespan(app):
            pass


class TestShutdownDrainsTrackedTasks:
    """In-flight tracked work must be awaited before the app-specific shutdown."""

    @pytest.mark.asyncio
    async def test_pending_task_is_awaited_before_on_shutdown(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        order: list[str] = []
        gate = asyncio.Event()

        async def work() -> None:
            await gate.wait()
            order.append("task-finished")

        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(), on_shutdown=lambda: order.append("shutdown"),
        )
        async with lifespan(app):
            spawn_tracked(work(), name="pending-at-shutdown")
            asyncio.get_running_loop().call_later(0.05, gate.set)

        assert order == ["task-finished", "shutdown"]

    @pytest.mark.asyncio
    async def test_task_still_pending_after_timeout_is_logged_at_error(
        self, app: FastAPI, monkeypatch, caplog,
    ) -> None:
        monkeypatch.setattr(
            "platform_shared.core.tracked_task.SHUTDOWN_DRAIN_TIMEOUT_SECONDS", 0.05,
        )
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        never = asyncio.Event()

        async def work() -> None:
            await never.wait()

        lifespan = create_app_lifespan(settings=_settings(), audit_config=_AUDIT_CONFIG)
        with caplog.at_level(logging.ERROR, logger="platform_shared.core.tracked_task"):
            async with lifespan(app):
                task = spawn_tracked(work(), name="stuck-reset-email")

        assert "stuck-reset-email" in caplog.text
        task.cancel()
        await drain_tracked()


class TestAuditConfig:
    """The lifespan attaches the audit listener with the app's configuration."""

    @pytest.mark.asyncio
    async def test_passes_the_apps_audit_config_to_the_listener(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        received: list[AuditConfig] = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners", received.append,
        )
        lifespan = create_app_lifespan(settings=_settings(), audit_config=_AUDIT_CONFIG)
        async with lifespan(app):
            pass
        assert received == [_AUDIT_CONFIG]

    @pytest.mark.asyncio
    async def test_without_audit_config_and_nothing_registered_boot_fails(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """The regression: app.core.audit was no longer imported, nothing was
        registered, and the listener attached anyway. Now boot refuses."""
        attach = MagicMock()
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", attach)
        bucket = MagicMock()
        lifespan = create_app_lifespan(settings=_settings(), bucket_init=bucket)
        with pytest.raises(AuditConfigurationError):
            async with lifespan(app):
                pass
        attach.assert_not_called()
        bucket.assert_not_called()

    @pytest.mark.asyncio
    async def test_without_audit_config_uses_the_legacy_registry(
        self, app: FastAPI, monkeypatch,
    ) -> None:
        """MGA's path: its sets are registered at import time."""
        register_sensitive_fields(AUDIT_BASELINE_SENSITIVE_FIELDS)
        register_skip_tables(AUDIT_BASELINE_SKIP_TABLES)
        received: list[AuditConfig] = []
        monkeypatch.setattr(
            "platform_shared.core.lifespan.register_audit_listeners", received.append,
        )
        lifespan = create_app_lifespan(settings=_settings())
        async with lifespan(app):
            pass
        assert received == [_AUDIT_CONFIG]


class TestSecretPathRoutesRegistered:
    """The lifespan registers the routes with a secret in their path once Sentry is up,
    so a request's token stays out of what Sentry is sent (see sentry_path_scrubbing)."""

    _TOKEN = "Zk3mQ9vTn2LpX7wRb4HsYa8D"

    def _sent_for_request(self, monkeypatch, *, init_sentry: bool) -> bytes:
        monkeypatch.setattr("platform_shared.core.lifespan.register_audit_listeners", MagicMock())
        lifespan = create_app_lifespan(
            audit_config=_AUDIT_CONFIG,
            settings=_settings(),
            init_sentry=(lambda: None) if init_sentry else None,
        )
        app = FastAPI(lifespan=lifespan)

        @app.get("/invites/{token}/info")
        def _info(token: str) -> None:
            raise RuntimeError(f"invite {token} failed")

        with captured_sentry(sentry_logs=False, extra_integrations=[StarletteIntegration(), FastApiIntegration()]) as transport:
            with TestClient(app, raise_server_exceptions=False) as client:
                client.get(f"/invites/{self._TOKEN}/info")
            sentry_sdk.flush()
        register_secret_path_routes(FastAPI())
        return sent_bytes(transport)

    def test_a_token_in_the_path_is_not_sent_once_the_lifespan_registered_the_routes(self, monkeypatch) -> None:
        assert self._TOKEN.encode() not in self._sent_for_request(monkeypatch, init_sentry=True)

    def test_an_app_that_opts_out_of_sentry_registers_nothing(self, monkeypatch) -> None:
        assert self._TOKEN.encode() in self._sent_for_request(monkeypatch, init_sentry=False)

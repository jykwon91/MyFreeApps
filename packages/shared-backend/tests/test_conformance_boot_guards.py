"""Conformance: every app boots through the shared Settings, lifespan and boot guards rather than a private copy."""
from __future__ import annotations

import ast
import re

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _read


# Apps that have intentionally opted OUT of Sentry error monitoring.
# Sentry is the one observability primitive made optional per-app — it
# mirrors the bucket_init / sms_required opt-out shape in
# platform_shared.core.lifespan (init_sentry now defaults to None).
# Membership here is a deliberate, reviewed product decision; the boot
# guards (turnstile, email, audit) are NOT optional and have no
# equivalent allowlist. The tests below enforce the opt-out in BOTH
# directions: an exempt app must have no Sentry wiring/wrapper, and a
# non-exempt app must keep the canonical wiring.
#
# - mygamingassistant: single-user casual app for the operator + a few
#   friends. No error-monitoring need; also conserves the shared free
#   Sentry quota (kept for the serious apps — MBK / MJH).
# - mylanguagetutor: operator opted out at launch (2026-09-30) — no
#   error-monitoring need yet. Anthropic failures still log at WARNING/ERROR
#   (platform_shared.extraction.anthropic_errors); re-enable by removing it
#   here and restoring app/core/observability.py + main.py wiring.
_SENTRY_EXEMPT = {"mygamingassistant", "mylanguagetutor"}


@pytest.mark.parametrize("app", _ALL_APPS)
class TestSettingsInheritsBaseAppSettings:
    """Each app's Settings class must inherit from BaseAppSettings.

    Drift trigger: someone subclasses pydantic.BaseSettings directly
    instead of platform_shared.core.settings.BaseAppSettings, which
    silently re-introduces every field that should be inherited.
    """

    def test_settings_subclass_imports_base(self, app: str) -> None:
        config_src = _read("apps", app, "backend", "app", "core", "config.py")
        assert "from platform_shared.core.settings import BaseAppSettings" in config_src, (
            f"{app}/backend/app/core/config.py must import BaseAppSettings "
            f"from platform_shared.core.settings — direct BaseSettings inheritance "
            f"violates the parity contract documented in CLAUDE.md."
        )
        assert "class Settings(BaseAppSettings)" in config_src, (
            f"{app}/backend/app/core/config.py: Settings class must inherit from "
            f"BaseAppSettings, not pydantic_settings.BaseSettings directly."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestNoLocalBootGuards:
    """Each app's main.py must NOT define its own _check_*_configured.

    The platform_shared.core.boot_guards module is the canonical home
    for boot-time fail-loud guards. Copy-pasting a private guard into
    app/main.py is the exact drift pattern this Tier-1 series removed
    (PRs #291–#293).
    """

    def test_no_private_check_turnstile_in_main(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "_check_turnstile_configured" not in main_src, (
            f"{app}/backend/app/main.py defines a local _check_turnstile_configured. "
            f"Use platform_shared.core.boot_guards.check_turnstile_configured() instead. "
            f"See PR #292 for the canonical extraction pattern."
        )

    def test_no_private_init_sentry_in_main(self, app: str) -> None:
        """init_sentry MAY be imported from app.core.observability (the per-app
        wrapper) but must NOT be redefined inline in main.py."""
        main_src = _read("apps", app, "backend", "app", "main.py")
        # Match a function definition, not an import or call site
        local_def = re.search(r"^def\s+init_sentry\s*\(", main_src, re.MULTILINE)
        assert local_def is None, (
            f"{app}/backend/app/main.py defines init_sentry() locally. "
            f"Import from app.core.observability (which delegates to "
            f"platform_shared.core.observability.init_sentry). See PR #291."
        )


@pytest.mark.parametrize(
    "parts",
    [("apps", app, "backend", "app", "core", "rate_limit.py") for app in _ALL_APPS]
    + [("infra", "templates", "scaffold", "backend", "app", "core", "rate_limit.py")],
    ids=[*_ALL_APPS, "scaffold"],
)
class TestLockCheckComesFromShared:
    """A copied lock check is how every app stopped recording refused sign-ins."""

    def test_uses_the_shared_factory(self, parts: tuple[str, ...]) -> None:
        assert "make_check_account_not_locked(" in _read(*parts)

    def test_has_no_lock_logic_of_its_own(self, parts: tuple[str, ...]) -> None:
        assert "locked_until" not in _read(*parts)

    def test_ip_limits_use_the_shared_factory(self, parts: tuple[str, ...]) -> None:
        source = _read(*parts)
        assert "make_check_login_ip_limit(login_limiter)" in source
        assert 'make_check_login_ip_limit(totp_limiter, extra_metadata={"gate": "totp"})' in source
        assert "LOGIN_BLOCKED_RATE_LIMIT" not in source

    def test_matches_email_like_the_login_does(self, parts: tuple[str, ...]) -> None:
        assert "get_by_email_ci as get_user_by_email" in _read(*parts)

    def test_ip_limit_runs_first(self, parts: tuple[str, ...]) -> None:
        main = _read(*parts[:-2], "main.py")
        assert main.index("Depends(check_login_rate_limit)") < main.index("Depends(check_account_not_locked)")


@pytest.mark.parametrize("app", _ALL_APPS)
class TestLifespanUsesSharedFactory:
    """Each app's lifespan must be built via the shared
    ``create_app_lifespan`` factory rather than a hand-rolled
    ``@asynccontextmanager`` that re-implements the canonical boot
    sequence.

    This is the parity contract: the boot order (sentry, turnstile,
    email, audit, bucket) is centralised in
    ``platform_shared.core.lifespan`` and unit-tested there. App
    main.py files just compose the factory with their settings + an
    optional bucket_init / on_startup / on_shutdown.
    """

    def test_imports_create_app_lifespan(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "from platform_shared.core.lifespan import create_app_lifespan" in main_src, (
            f"{app}/backend/app/main.py must import create_app_lifespan "
            f"from platform_shared.core.lifespan — see PR #301 for the "
            f"canonical lifespan composition pattern."
        )

    def test_calls_create_app_lifespan(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "create_app_lifespan(" in main_src, (
            f"{app}/backend/app/main.py must build its lifespan via "
            f"create_app_lifespan(...) instead of a hand-rolled "
            f"@asynccontextmanager."
        )

    def test_passes_settings_to_factory(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "settings=settings" in main_src, (
            f"{app}/backend/app/main.py must pass settings=settings to "
            f"create_app_lifespan so the boot guards can read sentry_dsn, "
            f"turnstile_secret_key, and email_backend."
        )

    def test_passes_init_sentry_to_factory(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        if app in _SENTRY_EXEMPT:
            # Positively enforce the opt-out so Sentry can't silently
            # creep back without also removing the app from
            # _SENTRY_EXEMPT (a reviewed, intentional act).
            assert "init_sentry=init_sentry" not in main_src, (
                f"{app} is in _SENTRY_EXEMPT but {app}/backend/app/main.py "
                f"still passes init_sentry=init_sentry to "
                f"create_app_lifespan. Remove the Sentry wiring or drop "
                f"{app} from _SENTRY_EXEMPT."
            )
            assert "import init_sentry" not in main_src, (
                f"{app} is in _SENTRY_EXEMPT but {app}/backend/app/main.py "
                f"still imports init_sentry. Remove the import or drop "
                f"{app} from _SENTRY_EXEMPT."
            )
            return
        assert "init_sentry=init_sentry" in main_src, (
            f"{app}/backend/app/main.py must pass init_sentry=init_sentry "
            f"to create_app_lifespan. The wrapper from "
            f"app.core.observability binds settings.sentry_dsn / "
            f"settings.environment internally. (If this app is "
            f"intentionally opting out of Sentry, add it to "
            f"_SENTRY_EXEMPT instead.)"
        )

    def test_passes_bucket_init_to_factory(self, app: str) -> None:
        """Both apps use MinIO and should wire ensure_bucket through
        the factory's bucket_init parameter so the canonical boot
        order (sentry → guards → audit → bucket → app-startup) is
        enforced."""
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "bucket_init=ensure_bucket" in main_src, (
            f"{app}/backend/app/main.py must pass "
            f"bucket_init=ensure_bucket to create_app_lifespan."
        )

    def test_does_not_define_local_lifespan(self, app: str) -> None:
        """The hand-rolled `async def lifespan(...)` was the drift surface
        this Tier-1 series eliminated. Apps must NOT redefine it."""
        main_src = _read("apps", app, "backend", "app", "main.py")
        # Match a function definition that opens a lifespan
        local_def = re.search(
            r"^async\s+def\s+lifespan\s*\(",
            main_src,
            re.MULTILINE,
        )
        assert local_def is None, (
            f"{app}/backend/app/main.py defines a local async lifespan(). "
            f"Use create_app_lifespan() from platform_shared instead. "
            f"App-specific startup/shutdown belongs in on_startup / "
            f"on_shutdown hooks passed to the factory."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestObservabilityWrapperShape:
    """Each app's app/core/observability.py must be a thin wrapper around
    platform_shared.core.observability.init_sentry — not a re-implementation."""

    def test_wrapper_imports_shared(self, app: str) -> None:
        wrapper_path = (
            _REPO_ROOT / "apps" / app / "backend" / "app" / "core"
            / "observability.py"
        )
        if app in _SENTRY_EXEMPT:
            # Opt-out apps must NOT carry a Sentry wrapper at all.
            # Asserting absence here is the positive enforcement; the
            # sdk-import test below is skipped (nothing to read).
            assert not wrapper_path.exists(), (
                f"{app} is in _SENTRY_EXEMPT but a Sentry wrapper still "
                f"exists at apps/{app}/backend/app/core/observability.py. "
                f"Delete it or drop {app} from _SENTRY_EXEMPT."
            )
            return
        wrapper_src = wrapper_path.read_text(encoding="utf-8")
        assert "from platform_shared.core.observability import" in wrapper_src, (
            f"{app}/backend/app/core/observability.py must import from "
            f"platform_shared.core.observability — see PR #291 for the "
            f"canonical wrapper shape."
        )

    def test_wrapper_does_not_import_sentry_sdk_directly(self, app: str) -> None:
        if app in _SENTRY_EXEMPT:
            pytest.skip(
                f"{app} opted out of Sentry (_SENTRY_EXEMPT) — no wrapper "
                f"to check; its absence is enforced by "
                f"test_wrapper_imports_shared."
            )
        wrapper_src = _read("apps", app, "backend", "app", "core", "observability.py")
        # Match an actual `import sentry_sdk` line — the wrapper must
        # delegate to the shared layer, not re-import sentry_sdk itself.
        # Skip comment lines so docstrings mentioning sentry_sdk don't
        # trigger a false-positive.
        for line in wrapper_src.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or stripped.startswith('"""'):
                continue
            assert not stripped.startswith("import sentry_sdk"), (
                f"{app}/backend/app/core/observability.py imports sentry_sdk "
                f"directly. The wrapper must delegate to "
                f"platform_shared.core.observability — sentry_sdk should only "
                f"be imported there."
            )
            assert not stripped.startswith("from sentry_sdk"), (
                f"{app}/backend/app/core/observability.py imports from "
                f"sentry_sdk directly. Delegate to "
                f"platform_shared.core.observability."
            )


# What each app passes as create_app_lifespan(anthropic_required=...). Every app must state its
# choice, so a new app that calls Claude can't boot in production without a key by omission.
# False means the app never calls Claude (mypizzatracker, the scaffold). mygamingassistant needs
# the key at boot only for its auto-classifier.
_ANTHROPIC_REQUIRED = {
    "mybookkeeper": "True",
    "myjobhunter": "True",
    "mylanguagetutor": "True",
    "mygamingassistant": "settings.enable_classifier",
    "myrecipes": "True",
    "myquicklist": "True",
    "myfoodlog": "False",
    "mypizzatracker": "False",
    "scaffold": "False",
}


def _lifespan_keyword(main_source: str, name: str) -> str | None:
    for node in ast.walk(ast.parse(main_source)):
        if isinstance(node, ast.Call) and ast.unparse(node.func) == "create_app_lifespan":
            return next((ast.unparse(kw.value) for kw in node.keywords if kw.arg == name), None)
    raise AssertionError("create_app_lifespan call not found")


class TestAnthropicKeyBootGuard:
    """The Claude API key guard runs from the shared lifespan, and no app skips the decision."""

    def test_every_app_is_listed(self) -> None:
        assert set(_ANTHROPIC_REQUIRED) - {"scaffold"} == set(_ALL_APPS), (
            "A new app must decide whether production boots without ANTHROPIC_API_KEY: "
            "add it to _ANTHROPIC_REQUIRED."
        )

    @pytest.mark.parametrize("app", sorted(_ANTHROPIC_REQUIRED))
    def test_app_states_its_choice(self, app: str) -> None:
        parts = ("infra", "templates", "scaffold") if app == "scaffold" else ("apps", app)
        value = _lifespan_keyword(_read(*parts, "backend", "app", "main.py"), "anthropic_required")
        assert value == _ANTHROPIC_REQUIRED[app], (
            f"{app}: create_app_lifespan needs anthropic_required={_ANTHROPIC_REQUIRED[app]}."
        )

    @pytest.mark.parametrize("app", sorted(a for a, v in _ANTHROPIC_REQUIRED.items() if v == "True"))
    def test_an_app_that_requires_the_key_declares_it_for_seed_env(self, app: str) -> None:
        """seed_env builds .env.docker from the example, so a missing line boots production without the key."""
        example = _read("apps", app, "backend", ".env.docker.example")
        assert re.search(r"^ANTHROPIC_API_KEY=", example, re.MULTILINE), (
            f"{app}: add ANTHROPIC_API_KEY= to backend/.env.docker.example (anthropic_required=True)."
        )

    def test_no_app_keeps_its_own_claude_key_guard(self) -> None:
        for app in _ALL_APPS:
            source = _read("apps", app, "backend", "app", "main.py")
            assert "check_extraction_configured" not in source and "ClassifierNotConfigured" not in source, (
                f"{app}: use create_app_lifespan(anthropic_required=...), not a local guard."
            )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestDocsDisabledInProduction:
    """Every app must gate its FastAPI docs/schema exposure through the shared
    ``docs_kwargs(settings.environment)`` helper.

    Interactive docs (/docs, /redoc) and the raw schema (/openapi.json)
    enumerate the whole API surface — disabled in production centrally via
    platform_shared.core.openapi.docs_kwargs. A future app that hand-rolls
    its FastAPI() without spreading the helper silently re-exposes them.
    """

    def test_main_imports_docs_kwargs(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "from platform_shared.core.openapi import docs_kwargs" in main_src, (
            f"{app}/backend/app/main.py must import docs_kwargs from "
            f"platform_shared.core.openapi to gate docs exposure in production."
        )

    def test_main_spreads_docs_kwargs_into_fastapi(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        assert "**docs_kwargs(settings.environment)" in main_src, (
            f"{app}/backend/app/main.py must spread "
            f"**docs_kwargs(settings.environment) into its FastAPI(...) "
            f"constructor so /docs, /redoc, and /openapi.json are disabled in "
            f"production."
        )


# The one app still on the legacy import-time audit registry. Its main.py must
# keep importing app.core.audit (that import is what fills the registry); the
# lifespan refuses to boot if the registry is empty. Remove it from here once
# its main.py passes audit_config=AUDIT_CONFIG like every other app.
_LEGACY_AUDIT_REGISTRY_APPS = {"mygamingassistant"}


class TestAuditConfigPassedToLifespan:
    """Every app hands its AuditConfig to create_app_lifespan explicitly.

    The audit listener used to read sets each app registered as an import-time
    side effect of app.core.audit. PR #2623 removed the only import of that
    module from five apps' main.py (it looked unused), so the listener attached
    with nothing registered and copied TOTP secrets, password hashes and
    encrypted PII into audit_logs in cleartext.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_main_passes_audit_config(self, app: str) -> None:
        main_src = _read("apps", app, "backend", "app", "main.py")
        if app in _LEGACY_AUDIT_REGISTRY_APPS:
            assert re.search(r"^from app\.core\.audit import ", main_src, re.MULTILINE), (
                f"{app} still uses the import-time audit registry, so app/main.py must "
                "import from app.core.audit. Better: pass audit_config=AUDIT_CONFIG to "
                f"create_app_lifespan and drop {app} from _LEGACY_AUDIT_REGISTRY_APPS."
            )
            return
        assert "audit_config=AUDIT_CONFIG" in main_src, (
            f"apps/{app}/backend/app/main.py must pass audit_config=AUDIT_CONFIG "
            "(from app.core.audit) to create_app_lifespan."
        )

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _LEGACY_AUDIT_REGISTRY_APPS])
    def test_audit_module_builds_config_without_side_effects(self, app: str) -> None:
        src = _read("apps", app, "backend", "app", "core", "audit.py")
        assert "AUDIT_CONFIG = AuditConfig(" in src
        assert "register_" not in src, (
            f"apps/{app}/backend/app/core/audit.py must not register audit sets as an "
            "import side effect; AUDIT_CONFIG is passed to the lifespan instead."
        )

    def test_scaffold_passes_audit_config(self) -> None:
        main_src = _read("infra", "templates", "scaffold", "backend", "app", "main.py")
        audit_src = _read("infra", "templates", "scaffold", "backend", "app", "core", "audit.py")
        assert "audit_config=AUDIT_CONFIG" in main_src
        assert "AUDIT_CONFIG = AuditConfig(" in audit_src
        assert "register_" not in audit_src


# mygamingassistant logs in with the real argon2 helper and never installs the
# fast one, so it is the one app whose conftest must NOT be held to this.
_FAST_HASHER_APPS = [app for app in _ALL_APPS if app != "mygamingassistant"]


class TestFastPasswordHelperInstalledFirst:
    """A conftest must install the fast password helper before importing any app code.

    A test module that does ``from fastapi_users.password import PasswordHelper``
    before the install keeps the real argon2 class, and the password it hashes
    can never log in. New apps inherit the scaffold's conftest, so it is held to
    the same rule as the apps.
    """

    @staticmethod
    def _assert_installs_before_app_imports(conftest: str, where: str) -> None:
        call = re.search(r"^install_fast_password_helper\(\)$", conftest, re.MULTILINE)
        assert call, f"{where} must call install_fast_password_helper() at module level."
        first_app_import = re.search(r"^(?:from|import) app\b", conftest, re.MULTILINE)
        assert first_app_import, f"{where} imports no app code, so the check is meaningless."
        assert call.start() < first_app_import.start(), (
            f"{where} must call install_fast_password_helper() before its first app import."
        )

    @pytest.mark.parametrize("app", _FAST_HASHER_APPS)
    def test_app_conftest_installs_before_app_imports(self, app: str) -> None:
        self._assert_installs_before_app_imports(
            _read("apps", app, "backend", "tests", "conftest.py"), f"apps/{app}/backend/tests/conftest.py",
        )

    def test_scaffold_conftest_installs_before_app_imports(self) -> None:
        self._assert_installs_before_app_imports(
            _read("infra", "templates", "scaffold", "backend", "tests", "conftest.py"),
            "the scaffold template's tests/conftest.py",
        )


class TestSentryDisabledInTests:
    """A conftest must blank SENTRY_DSN before importing any app code.

    Settings read the developer's ``.env``, which holds the real DSN; a test
    that boots the lifespan would otherwise report to the live Sentry project.
    CI has no ``.env``, so only this structural check can catch a deleted or
    reordered guard.
    """

    @staticmethod
    def _assert_blanks_dsn_before_app_imports(conftest: str, where: str) -> None:
        guard = re.search(r'^os\.environ\["SENTRY_DSN"\] = ""$', conftest, re.MULTILINE)
        assert guard, f'{where} must set os.environ["SENTRY_DSN"] = "" at module level.'
        first_app_import = re.search(r"^(?:from|import) app\b", conftest, re.MULTILINE)
        assert first_app_import, f"{where} imports no app code, so the check is meaningless."
        assert guard.start() < first_app_import.start(), (
            f"{where} must blank SENTRY_DSN before its first app import."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_app_conftest_blanks_dsn_before_app_imports(self, app: str) -> None:
        self._assert_blanks_dsn_before_app_imports(
            _read("apps", app, "backend", "tests", "conftest.py"), f"apps/{app}/backend/tests/conftest.py",
        )

    def test_scaffold_conftest_blanks_dsn_before_app_imports(self) -> None:
        self._assert_blanks_dsn_before_app_imports(
            _read("infra", "templates", "scaffold", "backend", "tests", "conftest.py"),
            "the scaffold template's tests/conftest.py",
        )

"""Conformance: sign-up, session, profile, TOTP and password-reset behaviour comes from the shared library."""
from __future__ import annotations

import ast
import re

import pytest

from tests.conformance_support import _ALL_APPS, _PHONE_SIGN_IN_APPS, _REPO_ROOT, _read


_TEST_ROUTE_MOUNT = re.compile(r"include_router\(\s*(_?test_helpers_router|test_helpers\.router)")


class TestDisplayNameValidation:
    """A display name the column can't store must be a 422, not a 500."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS if app != "mybookkeeper"]
        + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_schemas_use_shared_type(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "schemas", "user", "user_base.py")
        for schema in ("UserCreate", "UserUpdate"):
            body = source.split(f"class {schema}(", 1)[1].split("\nclass ", 1)[0]
            assert re.search(r"^\s+display_name: DisplayName\b", body, re.M), (
                f"{schema}.display_name must use platform_shared DisplayName."
            )


_REGISTRATION_EMAIL_MODULE = "platform_shared.schemas.registration_email"


def _mounts_a_register_router(backend: tuple[str, ...]) -> bool:
    """Whether any module of the backend calls fastapi-users' ``get_register_router``."""
    return any(
        "get_register_router" in path.read_text(encoding="utf-8")
        for path in _REPO_ROOT.joinpath(*backend, "app").rglob("*.py")
    )


def _registration_email_bindings(tree: ast.Module) -> list[str]:
    """Each place the module binds ``RegistrationEmail``: the module it is imported from, or a ``<kind>`` marker.

    Walks every nested statement, so a binding inside a ``try`` or ``if`` block counts. A binding is an import
    (a second plain import or an alias), a class or function, any store or delete of the name (assignment, unpacking,
    ``for``, ``with ... as``, walrus, augmented assignment, ``del``), a ``type`` alias, an ``except ... as`` name
    and a ``match`` capture.
    """
    name = "RegistrationEmail"
    bindings: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom | ast.Import):
            for alias in node.names:
                if (alias.asname or alias.name.split(".")[0]) != name:
                    continue
                plain = isinstance(node, ast.ImportFrom) and alias.asname is None
                bindings.append(str(node.module) if plain else "<aliased import>")
        elif isinstance(node, ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef) and node.name == name:
            bindings.append(f"<{type(node).__name__}>")
        elif isinstance(node, ast.Name) and node.id == name and isinstance(node.ctx, ast.Store | ast.Del):
            bindings.append("<store or del>")
        elif isinstance(node, ast.ExceptHandler) and node.name == name:
            bindings.append("<except as>")
        elif isinstance(node, ast.MatchAs | ast.MatchStar) and node.name == name:
            bindings.append("<match capture>")
    return bindings


def _user_create_email_problem(backend: tuple[str, ...]) -> str | None:
    """Why ``UserCreate.email`` doesn't run the shared disposable-inbox check, or None when it does.

    The annotation must be ``RegistrationEmail`` as imported from the shared module, and the module
    must not rebind that name (``RegistrationEmail = EmailStr`` would pass a text match and refuse nothing).
    """
    for path in sorted(_REPO_ROOT.joinpath(*backend, "app", "schemas").rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        user_create = next((n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "UserCreate"), None)
        if user_create is None:
            continue
        email = next(
            (n for n in user_create.body if isinstance(n, ast.AnnAssign) and getattr(n.target, "id", None) == "email"),
            None,
        )
        if email is None or ast.unparse(email.annotation) != "RegistrationEmail":
            return "UserCreate.email is not annotated RegistrationEmail"
        if _registration_email_bindings(tree) != [_REGISTRATION_EMAIL_MODULE]:
            return f"{path.name} doesn't import RegistrationEmail from {_REGISTRATION_EMAIL_MODULE}, or rebinds it"
        return None
    pytest.fail(f"{'/'.join(backend)} has no UserCreate schema.")


class TestSignUpRefusesDisposableEmail:
    """Every app with a public /auth/register types the email as the shared RegistrationEmail.

    A throwaway inbox would otherwise mint unlimited accounts, each with its own AI budget.
    An app that calls no ``get_register_router`` (single-user: the operator is seeded, nobody
    signs up) has no sign-up to protect and is exempt; mounting one later makes the rule apply.
    """

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_a_public_register_route_uses_registration_email(self, backend: tuple[str, ...]) -> None:
        if not _mounts_a_register_router(backend):
            pytest.skip("no /auth/register route is mounted: nobody can sign up")
        problem = _user_create_email_problem(backend)
        assert problem is None, (
            f"{problem}. UserCreate.email must be platform_shared.schemas.registration_email.RegistrationEmail, "
            "or a disposable inbox can sign up."
        )


class TestSessionInvalidation:
    """Token checks read ``auth_valid_after``, so every user model and schema needs it."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_model_has_the_session_cutoff(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "models", "user", "user.py")
        assert re.search(r"class User\(\s*SessionInvalidationMixin\b", source), (
            "User must inherit SessionInvalidationMixin, or every token check fails."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_a_migration_adds_the_session_cutoff(self, app: str) -> None:
        versions = _REPO_ROOT / "apps" / app / "backend" / "alembic" / "versions"
        assert any("auth_valid_after" in path.read_text(encoding="utf-8") for path in versions.glob("*.py"))


class TestProfileUpdateCantChangeCredentials:
    """``BaseUserUpdate`` accepts email and password, so a stolen token could take over the account."""

    @pytest.mark.parametrize(
        "schema_file",
        [
            ("apps", app, "backend", "app", "schemas", "user", "user.py" if app == "mybookkeeper" else "user_base.py")
            for app in _ALL_APPS
        ]
        + [("infra", "templates", "scaffold", "backend", "app", "schemas", "user", "user_base.py")],
        ids="/".join,
    )
    def test_user_update_is_limited_to_profile_fields(self, schema_file: tuple[str, ...]) -> None:
        source = _read(*schema_file)
        assert "class UserUpdate(SelfServiceUserUpdate):" in source
        update_body = source.split("class UserUpdate(SelfServiceUserUpdate):", 1)[1]
        assert not re.search(r"^\s+(email|password|is_superuser|is_active|is_verified)\s*:", update_body, re.M)
        assert "model_config" not in update_body, "UserUpdate must keep refusing unknown fields."


def _test_route_guard_and_mount(main_source: str) -> tuple[ast.stmt, ast.If]:
    """The statement before the ``if`` that mounts the test routes, and that ``if``."""
    tree = ast.parse(main_source)
    for node in ast.walk(tree):
        statements = getattr(node, "body", None)
        if not isinstance(statements, list):
            continue
        for index, statement in enumerate(statements):
            if isinstance(statement, ast.If) and _TEST_ROUTE_MOUNT.search(ast.unparse(statement)):
                assert index > 0, "nothing runs before the test routes mount"
                return statements[index - 1], statement
    raise AssertionError("test routes not found; update this test if they moved")


# MyGamingAssistant is maintained separately and keeps the guard's default.
_EXPLICIT_ENVIRONMENT_EXEMPT = {"mygamingassistant"}


class TestTestRoutesCantMountInProduction:
    """The boot guard's unit tests can't notice an app that stops calling it, or
    one whose mount starts following a different condition from the guard."""

    @pytest.mark.parametrize(
        "main_path",
        [("apps", app, "backend", "app", "main.py") for app in _ALL_APPS]
        + [("infra", "templates", "scaffold", "backend", "app", "main.py")],
        ids=lambda parts: parts[1],
    )
    def test_guard_checks_exactly_what_mounts_the_routes(self, main_path: tuple[str, ...]) -> None:
        guard, mount = _test_route_guard_and_mount(_read(*main_path))

        assert isinstance(guard, ast.Expr) and isinstance(guard.value, ast.Call)
        assert ast.unparse(guard.value.func) == "check_test_mode_off"
        flag_is_on = next(kw.value for kw in guard.value.keywords if kw.arg == "flag_is_on")
        assert ast.dump(flag_is_on) == ast.dump(mount.test)
        if main_path[1] in _EXPLICIT_ENVIRONMENT_EXEMPT:
            return
        explicit = next(
            (kw.value for kw in guard.value.keywords if kw.arg == "environment_is_explicit"), None,
        )
        assert explicit is not None and ast.unparse(explicit) == "settings.environment_is_explicit", (
            "check_test_mode_off must get environment_is_explicit=settings.environment_is_explicit, "
            "so a defaulted ENVIRONMENT can't unlock the test routes."
        )


class TestTotpRoutesAreShared:
    """A fix to two-factor login must reach every app, so no app keeps its own copy."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_app_uses_the_shared_router_with_every_login_check(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "api", "totp.py")
        assert "build_totp_router(" in source
        assert "@router." not in source
        for check in ("check_login_rate_limit", "check_totp_rate_limit", "check_totp_account_not_locked"):
            assert f"Depends({check})" in source, f"TOTP login must keep {check}."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_app_binds_the_shared_two_factor_service(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "services", "user", "totp_service.py")
        assert "TotpAccountService(" in source
        assert "async def " not in source, "Two-factor logic belongs in TotpAccountService."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_model_has_the_replay_marker(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "models", "user", "user.py")
        assert "TotpReplayGuardMixin" in source, "Every two-factor check reads totp_last_used_step."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_user_delete_is_behind_the_strict_gate(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "main.py")
        assert "build_users_router(" in source
        assert "current_strict_superuser=current_strict_superuser," in source
        assert "get_users_router" not in source, "Its delete route takes a superuser token alone."

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_admin_delete_prepares_like_self_delete(self, backend: tuple[str, ...]) -> None:
        hook = "prepare_deletion=account_deletion_service.prepare_deletion,"
        self_delete = hook in _read(*backend, "app", "api", "account.py")
        admin_delete = hook in _read(*backend, "app", "main.py")
        assert self_delete == admin_delete, (
            "build_users_router must get the same prepare_deletion as build_account_deletion_router, "
            "or an admin's delete skips what the user's own clears."
        )

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_refresh_sessions_are_registered_and_never_audited(self, backend: tuple[str, ...]) -> None:
        assert "RefreshSession" in _read(*backend, "app", "models", "__init__.py")
        assert '"refresh_sessions"' in _read(*backend, "app", "core", "audit.py"), (
            "An audit row would copy the secret hashes."
        )

    @pytest.mark.parametrize("app", _PHONE_SIGN_IN_APPS)
    def test_apps_with_phone_sign_in_mount_the_routes(self, app: str) -> None:
        assert "app.include_router(mobile_auth.router)" in _read("apps", app, "backend", "app", "main.py")

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _PHONE_SIGN_IN_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_two_factor_changes_can_keep_the_phone_signed_in(self, backend: tuple[str, ...]) -> None:
        """Without it, the phone turning 2FA on or off gets an error instead."""
        source = _read(*backend, "app", "services", "user", "totp_service.py")
        assert "session_model=RefreshSession," in source

    @pytest.mark.parametrize("app", [app for app in _PHONE_SIGN_IN_APPS if app != "mybookkeeper"])
    def test_phone_sign_in_wiring_matches_mybookkeeper(self, app: str) -> None:
        """The routes come from platform_shared; each app's file only wires its own
        dependencies in, so the files stay identical."""
        wiring = ("backend", "app", "api", "mobile_auth.py")
        assert _read("apps", app, *wiring) == _read("apps", "mybookkeeper", *wiring)

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_a_migration_creates_refresh_sessions(self, app: str) -> None:
        versions = _REPO_ROOT / "apps" / app / "backend" / "alembic" / "versions"
        assert any('"refresh_sessions"' in path.read_text(encoding="utf-8") for path in versions.glob("*.py"))

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_a_migration_adds_the_replay_marker(self, app: str) -> None:
        versions = _REPO_ROOT / "apps" / app / "backend" / "alembic" / "versions"
        assert any("totp_last_used_step" in path.read_text(encoding="utf-8") for path in versions.glob("*.py"))


# Apps whose user manager still delivers the reset email inside its own
# on_after_forgot_password (so a send failure is a 5xx for a registered address
# and the send delays the response). Listing an app here is a reviewed
# exception, not a default.
# - mygamingassistant: not yet converted to PlatformBaseUserManager's
#   send_password_reset_email hook; single-user, so no account to reveal.
_PASSWORD_RESET_HOOK_EXEMPT = {"mygamingassistant"}


class TestPasswordResetUsesTheSharedHook:
    """A missing send_password_reset_email would only fail when someone resets a password."""

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _PASSWORD_RESET_HOOK_EXEMPT])
    def test_app_implements_the_sender(self, app: str) -> None:
        source = _read("apps", app, "backend", "app", "core", "auth.py")
        assert "async def send_password_reset_email(self, email: str, token: str)" in source, (
            f"apps/{app}/backend/app/core/auth.py must override send_password_reset_email"
        )

    @pytest.mark.parametrize("app", [a for a in _ALL_APPS if a not in _PASSWORD_RESET_HOOK_EXEMPT])
    def test_app_does_not_bypass_the_shared_flow(self, app: str) -> None:
        source = _read("apps", app, "backend", "app", "core", "auth.py")
        assert "def on_after_forgot_password" not in source, (
            f"apps/{app} overrides on_after_forgot_password; implement send_password_reset_email "
            "instead so the send runs in the background and its failure cannot reveal the account"
        )

    def test_scaffold_implements_the_sender(self) -> None:
        source = _read("infra", "templates", "scaffold", "backend", "app", "core", "auth.py")
        assert "async def send_password_reset_email(self, email: str, token: str)" in source
        assert "def on_after_forgot_password" not in source


class TestPasswordResetLeaves2faOn:
    """A reset proves control of the mailbox only: no app may turn 2FA off for it, or
    replace the shared step that keeps a 2FA account's lockout in place."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_the_manager_does_not_touch_2fa_on_reset(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "core", "auth.py")
        manager = next(
            node for node in ast.parse(source).body if isinstance(node, ast.ClassDef) and node.name == "UserManager"
        )
        methods = {node.name: node for node in manager.body if isinstance(node, ast.AsyncFunctionDef)}
        assert not {"reset_password", "_update"} & set(methods), (
            f"{'/'.join(backend)} replaces the shared password reset"
        )
        hook = methods.get("on_after_reset_password")
        assert hook is None or "totp" not in ast.unparse(hook), (
            f"{'/'.join(backend)} on_after_reset_password must leave 2FA alone"
        )


class TestManagerHooksSaveWhatTheyWrite:
    """``get_db`` never commits, so a row a hook adds to the request's session is dropped
    without an error. Hooks write inside ``self.unit_of_work()``, which commits."""

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [("infra", "templates", "scaffold", "backend")],
        ids="/".join,
    )
    def test_the_manager_never_takes_the_request_session(self, backend: tuple[str, ...]) -> None:
        source = _read(*backend, "app", "core", "auth.py")
        manager = next(
            node for node in ast.parse(source).body if isinstance(node, ast.ClassDef) and node.name == "UserManager"
        )
        taken = [
            node.lineno for node in ast.walk(manager) if isinstance(node, ast.Attribute) and node.attr == "user_db"
        ]
        assert not taken, (
            f"{'/'.join(backend)}/app/core/auth.py lines {taken}: write inside self.unit_of_work(); "
            "nothing commits self.user_db.session"
        )

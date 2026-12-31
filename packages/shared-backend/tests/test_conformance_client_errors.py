"""Conformance: every app takes client error reports through the shared route, model and tables."""
from __future__ import annotations

import re
from pathlib import Path

import pytest
from platform_shared.core import client_error_constants as _client_errors
from platform_shared.core.sql_in_list import sql_in_list
from platform_shared.testing.scrub_proof_marker import MARKER_PREFIX, scrub_proof_marker

from tests.audit_config_source import audit_config_names
from tests.client_error_marker_source import (
    WHY as MARKER_WHY,
    e2e_lookup_specs,
    e2e_marker_prefixes,
    e2e_marker_problems,
    marker_problem_report,
    python_lookup_files,
    python_marker_problems,
)
from tests.client_error_migrations import app_report_table, migrated_indexes
from tests.migrated_index import MigratedIndex
from tests.session_bound_exports import barrel_imports, session_bound_exports
from tests.conformance_support import (
    _ALL_APPS,
    _PHONE_APPS,
    _PHONE_APP_MOBILE_DIRS,
    _PHONE_SIGN_IN_APPS,
    _REPO_ROOT,
    _SCAFFOLD_BACKEND,
    _read,
)


_PHONE_APPS_WITHOUT_SIGN_IN = [app for app in _PHONE_APPS if app not in _PHONE_SIGN_IN_APPS]
# Apps that take POST /errors: every phone app, and any app that ships the route file must wire it fully.
_ERROR_ROUTE_APPS = [
    app for app in _ALL_APPS
    if app in _PHONE_APPS or (_REPO_ROOT / "apps" / app / "backend" / "app" / "api" / "client_errors.py").exists()
]


_ERROR_BACKENDS = [
    ("apps", app, "backend") for app in ["mybookkeeper", *(a for a in _ERROR_ROUTE_APPS if a != "mybookkeeper")]
] + [_SCAFFOLD_BACKEND]
# MyBookkeeper's sign-in chain tests have their own fixtures, so the others are compared with this one, named so a
# copy that drifts fails under its own name rather than whichever app sorts first.
_ERROR_TESTS_REFERENCE = ("apps", "myjobhunter", "backend")


def _defines_the_report_model(backend: tuple[str, ...]) -> bool:
    models = _REPO_ROOT.joinpath(*backend, "app", "models")
    return any("ClientErrorReportMixin" in path.read_text(encoding="utf-8") for path in models.rglob("*.py"))


# Every backend that has the table, wired to POST /errors or not.
_REPORT_TABLE_BACKENDS = [
    backend
    for backend in [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND]
    if _defines_the_report_model(backend)
]
# Every app's E2E specs that look a client error report up by its text.
_E2E_LOOKUP_SPECS = [spec for e2e_dir in sorted(_REPO_ROOT.glob("apps/*/frontend/e2e")) for spec in e2e_lookup_specs(e2e_dir)]
# Backends whose user table is "user", not MBK's "users".
_SINGULAR_USER_TABLE_BACKENDS = [
    _SCAFFOLD_BACKEND,
    ("apps", "mygamingassistant", "backend"),
    ("apps", "myquicklist", "backend"),
    ("apps", "myfoodlog", "backend"),
]

# Routes that serve signed-out callers on purpose, besides POST /errors.
_OPTIONAL_SIGN_IN_ROUTES = {
    # Public recipes are readable signed out; the owner sees their private ones too.
    "myrecipes": {"app/api/recipes.py"},
}


class TestClientErrorReportingIsShared:
    """Every app with a phone, or that ships the route, stores the errors its phone (and website) report on its own server.

    The route, model columns and phone reporter live in the shared packages; the apps only wire them in.
    New apps get the same wiring from the scaffold.
    """

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_app_mounts_the_error_route(self, backend: tuple[str, ...]) -> None:
        assert "app.include_router(client_errors.router)" in _read(*backend, "app", "main.py")

    @pytest.mark.parametrize(
        "parts",
        [
            ("app", "api", "client_errors.py"),
            ("app", "models", "system", "client_error_report.py"),
        ],
        ids="/".join,
    )
    @pytest.mark.parametrize("backend", _ERROR_BACKENDS[1:], ids="/".join)
    def test_error_wiring_matches_mybookkeeper(self, backend: tuple[str, ...], parts: tuple[str, ...]) -> None:
        # The scaffold's and MyGamingAssistant's user table is "user"; MyBookkeeper's is "users".
        wiring = _read(*backend, *parts)
        if backend in _SINGULAR_USER_TABLE_BACKENDS:
            if 'ForeignKey("users.id"' in _read(*_ERROR_BACKENDS[0], *parts):
                assert 'ForeignKey("user.id"' in wiring, "this backend's user table is named user"
            wiring = wiring.replace('ForeignKey("user.id"', 'ForeignKey("users.id"')
        assert wiring == _read(*_ERROR_BACKENDS[0], *parts)

    @pytest.mark.parametrize(
        "backend", [b for b in _ERROR_BACKENDS[1:] if b != _ERROR_TESTS_REFERENCE], ids="/".join,
    )
    def test_the_sign_in_chain_tests_are_the_same_everywhere(self, backend: tuple[str, ...]) -> None:
        """MyBookkeeper's copy differs only in its fixtures: its unit tests have no migrated app database."""
        parts = ("tests", "test_client_errors_auth.py")
        assert _read(*backend, *parts) == _read(*_ERROR_TESTS_REFERENCE, *parts)

    def test_mybookkeepers_sign_in_chain_tests_match_the_others(self) -> None:
        parts = ("tests", "test_client_errors_auth.py")
        tests_from = "\nasync def _stored_user_id("
        mbk = _read(*_ERROR_BACKENDS[0], *parts)
        assert tests_from in mbk
        assert mbk.split(tests_from, 1)[1] == _read(*_ERROR_TESTS_REFERENCE, *parts).split(tests_from, 1)[1]

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_a_report_looked_up_by_its_text_is_looked_up_by_a_scrub_proof_marker(self, backend: tuple[str, ...]) -> None:
        lookups = python_lookup_files(_REPO_ROOT.joinpath(*backend, "tests"))
        assert lookups, "no test looks a report up by its text, so this guard checks nothing here"
        problems = {
            path.relative_to(_REPO_ROOT).as_posix(): found
            for path in lookups
            if (found := python_marker_problems(path.read_text(encoding="utf-8")))
        }
        assert not problems, f"{marker_problem_report(problems)}\n\n{MARKER_WHY}"

    @pytest.mark.parametrize("spec", _E2E_LOOKUP_SPECS, ids=lambda spec: spec.relative_to(_REPO_ROOT).as_posix())
    def test_an_e2e_spec_that_looks_a_report_up_by_its_text_uses_the_scrub_proof_marker_fixture(self, spec: Path) -> None:
        source = spec.read_text(encoding="utf-8")
        problems = e2e_marker_problems(source)
        assert not problems, f"{marker_problem_report({spec.relative_to(_REPO_ROOT).as_posix(): problems})}\n\n{MARKER_WHY}"
        for prefix in e2e_marker_prefixes(source):
            scrub_proof_marker(prefix)  # raises when the Python rule or the scrubber would refuse this prefix

    def test_the_e2e_guard_has_a_spec_to_check(self) -> None:
        assert _E2E_LOOKUP_SPECS, "no E2E spec looks a client error report up by its text, so the guard above checks nothing"

    def test_the_e2e_marker_fixture_makes_the_same_markers_as_the_python_helper(self) -> None:
        fixture = _read("apps", "mybookkeeper", "frontend", "e2e", "fixtures", "scrub-proof-marker.ts")
        assert f"/^{MARKER_PREFIX.pattern}$/" in fixture, "the fixture's prefix rule differs from scrub_proof_marker's"
        assert 'randomUUID().replace(/-/g, "")' in fixture, "the fixture's digits are not a uuid's 32 hex digits without hyphens"
        assert "${prefix}-${" in fixture, "the fixture's marker is not the prefix, a hyphen and the digits"

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_the_model_is_registered(self, backend: tuple[str, ...]) -> None:
        assert "from app.models.system.client_error_report import ClientErrorReport" in _read(
            *backend, "app", "models", "__init__.py",
        )

    def test_every_error_backend_has_the_table(self) -> None:
        """Guards ``_REPORT_TABLE_BACKENDS``, which the audit test below follows: an empty one checks nothing."""
        assert set(_ERROR_BACKENDS) <= set(_REPORT_TABLE_BACKENDS)

    @pytest.mark.parametrize("backend", _REPORT_TABLE_BACKENDS, ids="/".join)
    def test_reports_are_never_audited(self, backend: tuple[str, ...]) -> None:
        """Anyone can send one signed out. An audit row would copy the free text and stack past the
        30-day prune (a Core delete, which audits nothing) and past the account's deletion."""
        skipped = audit_config_names(_REPO_ROOT.joinpath(*backend, "app", "core", "audit.py"), "_SKIP_TABLES")
        assert "client_error_reports" in skipped

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_startup_prunes_expired_reports(self, backend: tuple[str, ...]) -> None:
        """Nothing else prunes a table that stopped getting reports."""
        assert "prune_client_errors=client_errors.prune_on_startup," in _read(*backend, "app", "main.py")

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_the_migration_matches_the_shared_constants(self, backend: tuple[str, ...]) -> None:
        """The migration froze the columns and CHECK lists; a constant that moved without one would break inserts."""
        [migration] = [
            text
            for path in _REPO_ROOT.joinpath(*backend, "alembic", "versions").glob("*.py")
            if 'create_table(\n        "client_error_reports"' in (text := path.read_text(encoding="utf-8"))
        ]
        c = _client_errors
        for column, length in [
            ("platform", c.CLIENT_ERROR_PLATFORM_COLUMN_LENGTH),
            ("kind", c.CLIENT_ERROR_KIND_COLUMN_LENGTH),
            ("app_version", c.CLIENT_ERROR_APP_VERSION_MAX_LENGTH),
            ("screen", c.CLIENT_ERROR_SCREEN_MAX_LENGTH),
            ("error_code", c.CLIENT_ERROR_CODE_MAX_LENGTH),
            ("message", c.CLIENT_ERROR_MESSAGE_MAX_LENGTH),
        ]:
            assert f'sa.Column("{column}", sa.String({length}), nullable=' in migration, column
        assert f'"platform IN {sql_in_list(c.CLIENT_ERROR_PLATFORMS)}"' in migration
        assert f'"kind IN {sql_in_list(c.CLIENT_ERROR_KINDS)}"' in migration
        assert 'postgresql_where=sa.text("error_code IS NOT NULL")' in migration
        assert migration.count("op.execute(\"SET LOCAL lock_timeout = '5s'\")") == 2
        assert max(len(kind) for kind in c.CLIENT_ERROR_KINDS) <= c.CLIENT_ERROR_KIND_COLUMN_LENGTH
        assert max(len(platform) for platform in c.CLIENT_ERROR_PLATFORMS) <= c.CLIENT_ERROR_PLATFORM_COLUMN_LENGTH

    @pytest.mark.parametrize("backend", _ERROR_BACKENDS, ids="/".join)
    def test_the_migrations_leave_exactly_the_models_indexes(self, backend: tuple[str, ...]) -> None:
        """Replaying the migrations' upgrades leaves the indexes the app's own model declares, no more and no fewer.

        Each with the model's columns, partial predicate and uniqueness, so an index added to
        ``ClientErrorReportMixin`` can't ship without a migration in every app.
        """
        model = app_report_table(_REPO_ROOT.joinpath(*backend))
        migrated = migrated_indexes(_REPO_ROOT.joinpath(*backend, "alembic", "versions"), model.name)

        assert set(migrated) == {index.name for index in model.indexes}
        for index in model.indexes:
            where = index.dialect_options["postgresql"]["where"]
            assert migrated[index.name] == MigratedIndex(
                columns=tuple(column.name for column in index.columns),
                postgresql_where=None if where is None else str(where),
                unique=bool(index.unique),
            ), index.name

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_the_edge_caps_error_report_bodies(self, app: str) -> None:
        caddy = _read("apps", app, "docker", "Caddyfile.docker")
        block = f"    request_body /api/errors {{\n        max_size {_client_errors.CLIENT_ERROR_BODY_MAX_SIZE}\n    }}\n"
        if app in _ERROR_ROUTE_APPS:
            # At site level, after the general cap, so it covers both /api/* handlers.
            assert block in caddy
            assert caddy.index("    request_body {\n") < caddy.index(block)
        else:
            assert "/api/errors" not in caddy

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_only_the_error_route_signs_in_optionally(self, app: str) -> None:
        """A route that takes ``current_user_optional`` serves signed-out callers. Each one is a decision."""
        allowed = {"app/core/auth.py", "app/api/client_errors.py"} | _OPTIONAL_SIGN_IN_ROUTES.get(app, set())
        backend = _REPO_ROOT / "apps" / app / "backend"
        users = {
            path.relative_to(backend).as_posix()
            for path in (backend / "app").rglob("*.py")
            if "current_user_optional" in path.read_text(encoding="utf-8")
        }
        assert users <= allowed, sorted(users - allowed)

    @pytest.mark.parametrize("mobile", _PHONE_APP_MOBILE_DIRS, ids="/".join)
    def test_the_phone_installs_the_reporter_at_startup(self, mobile: tuple[str, ...]) -> None:
        store = _read(*mobile, "src", "lib", "store.ts")
        signs_in = mobile[:2] not in [("apps", app) for app in _PHONE_APPS_WITHOUT_SIGN_IN]
        call = "installErrorReporting({ baseUrl: API_BASE_URL, session });" if signs_in else (
            "installErrorReporting({ baseUrl: API_BASE_URL });"
        )
        assert call in store

    @pytest.mark.parametrize("app", _PHONE_APPS_WITHOUT_SIGN_IN)
    def test_a_phone_app_without_sign_in_has_no_sign_in_code(self, app: str) -> None:
        """`mobile_sign_in: false` drops the backend's phone sign-in checks, so the phone app must match it."""
        mobile = _REPO_ROOT / "apps" / app / "mobile"
        assert not (mobile / "app" / "sign-in.tsx").exists()
        assert not (_REPO_ROOT / "apps" / app / "backend" / "app" / "api" / "mobile_auth.py").exists(), (
            "mobile_sign_in: false, but the backend ships mobile_auth.py; drop one or the other."
        )
        # These throw without a SessionProvider, and an app without sign-in has none.
        needs_session = session_bound_exports(_REPO_ROOT / "packages" / "shared-mobile" / "src") | {"createMobileSession"}
        for path in (p for folder in ("app", "src") for p in (mobile / folder).rglob("*.ts*")):
            used = barrel_imports(path.read_text(encoding="utf-8")) & needs_session
            assert not used, f"{path.relative_to(mobile).as_posix()} imports {sorted(used)}"

    @pytest.mark.parametrize(
        "mobile", [d for d in _PHONE_APP_MOBILE_DIRS if d[:2] not in [("apps", a) for a in _PHONE_APPS_WITHOUT_SIGN_IN]],
        ids="/".join,
    )
    def test_a_phone_app_that_signs_in_gives_the_root_its_session(self, mobile: tuple[str, ...]) -> None:
        """RootProviders' session is optional for apps without sign-in, so TypeScript no longer insists on it."""
        assert re.search(r"<RootProviders\s+session=\{session\}>", _read(*mobile, "app", "_layout.tsx"))

    @pytest.mark.parametrize("mobile", _PHONE_APP_MOBILE_DIRS, ids="/".join)
    def test_the_phone_tells_reports_the_screen(self, mobile: tuple[str, ...]) -> None:
        assert "  useReportedScreen();\n" in _read(*mobile, "app", "_layout.tsx")

    @pytest.mark.parametrize("mobile", _PHONE_APP_MOBILE_DIRS, ids="/".join)
    def test_phone_tests_never_send_reports(self, mobile: tuple[str, ...]) -> None:
        """The store installs the reporter, so without this every app test would post to a real address."""
        assert "packages/shared-mobile/jest/errorReporting.js" in _read(*mobile, "jest.config.js")

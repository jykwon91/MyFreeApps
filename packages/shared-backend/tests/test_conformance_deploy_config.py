"""Conformance: per-app deploy configuration, third-party imports, env examples, log search and the backend CLI."""
from __future__ import annotations

import re

import pytest
import yaml

from platform_shared.workers.heartbeat_healthcheck import heartbeat_healthcheck_test

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND, _app_config, _read


# A KEY=value line of an env file.
_ENV_LINE = re.compile(r"^([A-Z][A-Z0-9_]*)=(.*)$", re.MULTILINE)


# Apps whose deploy workflow runs in-container steps after migrate (driven by
# app.yaml `post_deploy_commands`). MGA auto-seeds its public lineup library on
# every deploy; the canonical apps keep the list empty. The inverse check guards
# against the auto-import leaking into an app with no library to import.
_POST_DEPLOY_APPS = {"mygamingassistant"}


class TestPostDeployCommands:
    """`post_deploy_commands` in app.yaml must render into the deploy workflow
    as in-container `docker compose exec` steps AFTER `up`, which runs the migrate service.

    MGA uses this to auto-seed its public lineup library (load-fixtures +
    import-lineups) so a merged library-pack update goes live with no manual
    VPS step. Empty for every other app — and the inverse test below asserts
    their deploy workflow has no post-deploy block, so the auto-import can't
    silently run where there is no library.
    """

    @pytest.mark.parametrize("app", sorted(_POST_DEPLOY_APPS))
    def test_deploy_workflow_runs_post_deploy_commands(self, app: str) -> None:
        wf = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "Run post-deploy commands" in wf, (
            f"deploy-{app}.yml must contain the post-deploy block rendered from "
            f"apps/{app}/app.yaml `post_deploy_commands`. Re-run "
            f"`python -m platform_shared.infra.render --app {app}`."
        )
        assert "python -m app.cli load-fixtures" in wf, (
            f"deploy-{app}.yml must run `load-fixtures` in-container so a new map "
            f"fixture is seeded before import-lineups resolves its slugs."
        )
        assert "python -m app.cli import-lineups" in wf, (
            f"deploy-{app}.yml must run `import-lineups` in-container so the "
            f"image-baked lineup pack is reconciled into prod on every deploy."
        )
        assert wf.index("app_compose up -d") < wf.index("import-lineups"), (
            f"deploy-{app}.yml: post-deploy commands must run AFTER "
            f"`up` has migrated (import resolves against migrated tables)."
        )

    @pytest.mark.parametrize("app", sorted(set(_ALL_APPS) - _POST_DEPLOY_APPS))
    def test_no_post_deploy_block_for_other_apps(self, app: str) -> None:
        wf = _read(".github", "workflows", f"deploy-{app}.yml")
        assert "Run post-deploy commands" not in wf, (
            f"deploy-{app}.yml has a post-deploy block but {app}'s "
            f"`post_deploy_commands` is empty in app.yaml. Re-render."
        )
        assert "import-lineups" not in wf, (
            f"deploy-{app}.yml references import-lineups but {app} is not a "
            f"post-deploy app — the MGA-only auto-import leaked into it."
        )


def _workers_with_healthcheck() -> list[tuple[str, dict]]:
    pairs: list[tuple[str, dict]] = []
    for app in _ALL_APPS:
        config = yaml.safe_load(_read("apps", app, "app.yaml"))
        pairs.extend(
            (app, w) for w in config.get("workers", []) if "healthcheck" in w
        )
    return pairs


class TestWorkerHealthchecksGateDeploy:
    """A worker that declares `healthcheck` in app.yaml must get a compose
    healthcheck AND a deploy-workflow wait on it.

    Without the deploy wait, a worker that crashes on misconfig just
    restart-loops (`restart: unless-stopped`) while the deploy reports green —
    the fail-loud boot guard would be invisible. MJH's discovery scheduler is
    the first such worker.
    """

    @pytest.mark.parametrize(
        ("app", "worker"),
        _workers_with_healthcheck(),
        ids=lambda v: v if isinstance(v, str) else v["name"],
    )
    def test_compose_and_deploy_wire_the_healthcheck(self, app: str, worker: dict) -> None:
        compose = yaml.safe_load(_read("apps", app, "docker-compose.yml"))
        service = compose["services"][worker["name"]]
        expected = heartbeat_healthcheck_test(
            worker["healthcheck"]["heartbeat_path"], worker["healthcheck"]["heartbeat_max_age_seconds"],
        )
        # Compose reads `$` as interpolation, so the rendered file doubles each one.
        assert service.get("healthcheck", {}).get("test") == [part.replace("$", "$$") for part in expected], (
            f"{app}/docker-compose.yml `{worker['name']}` must carry the healthcheck "
            f"declared in app.yaml. Re-render."
        )
        wf = _read(".github", "workflows", f"deploy-{app}.yml")
        assert f"Wait for {worker['name']} worker health check" in wf, (
            f"deploy-{app}.yml must wait for the `{worker['name']}` worker to report "
            f"healthy, or a crash-looping worker ships unnoticed. Re-render."
        )

    @pytest.mark.parametrize(
        ("app", "worker_name"),
        [
            ("myjobhunter", "scheduler"),
            ("mygamingassistant", "scheduler"),
            ("mybookkeeper", "scheduler"),
            ("mybookkeeper", "upload-processor"),
        ],
    )
    def test_background_job_workers_declare_a_healthcheck(self, app: str, worker_name: str) -> None:
        """These workers run jobs nothing else runs (schedulers, MBK document
        extraction). Without a healthcheck the parametrized test above skips
        them, and a crash-looping one ships with a green deploy."""
        config = yaml.safe_load(_read("apps", app, "app.yaml"))
        workers = {w["name"]: w for w in config.get("workers", [])}
        assert "healthcheck" in workers.get(worker_name, {}), (
            f"apps/{app}/app.yaml worker `{worker_name}` must declare a `healthcheck` "
            f"so the deploy waits for it."
        )

    @pytest.mark.parametrize(
        ("app", "worker_module"),
        [
            ("myjobhunter", "app.workers.discovery_scheduler_worker"),
            ("mygamingassistant", "app.workers.scheduler_worker"),
        ],
    )
    def test_apscheduler_runs_only_in_its_own_service(self, app: str, worker_module: str) -> None:
        """These apis run 2 uvicorn workers, and a scheduler started in the
        lifespan runs once per worker (every job twice). The scheduler must
        live in one dedicated, healthchecked service and the api lifespan must
        not start one."""
        compose = yaml.safe_load(_read("apps", app, "docker-compose.yml"))
        scheduler = compose["services"]["scheduler"]
        assert scheduler["command"] == ["python", "-m", worker_module]
        assert "healthcheck" in scheduler, (
            f"apps/{app}: the scheduler service needs a healthcheck so the deploy gates on it."
        )
        main = _read("apps", app, "backend", "app", "main.py")
        assert "start_scheduler" not in main, (
            f"apps/{app}/backend/app/main.py must not start a scheduler — "
            "every uvicorn worker would run its own copy."
        )


def _worker_services() -> list[tuple[str, str]]:
    return [(app, w["name"]) for app in _ALL_APPS for w in _app_config(app).get("workers", [])]


class TestWorkerHealthchecksStartNoPython:
    """A worker healthcheck that launches ``python`` starts an interpreter (and,
    for ``python -m app...``, imports the app) every interval: on prod that was
    ~92% of a core per launch, across five workers, a large share of the host's
    steady CPU. Workers write a heartbeat file and the check is a shell age test
    on it. (The api's probe is a one-line ``urllib`` call, not an app import.)
    """

    @pytest.mark.parametrize(("app", "worker"), _worker_services())
    def test_no_worker_healthcheck_starts_python(self, app: str, worker: str) -> None:
        compose = yaml.safe_load(_read("apps", app, "docker-compose.yml"))
        test = compose["services"][worker].get("healthcheck", {}).get("test", [])
        assert not any("python" in part for part in test), (
            f"apps/{app}/docker-compose.yml `{worker}` healthcheck starts python: {test}. "
            f"Give the worker a heartbeat file and declare `heartbeat_path` / "
            f"`heartbeat_max_age_seconds` under its app.yaml healthcheck."
        )


@pytest.mark.parametrize("app", _ALL_APPS)
class TestComposeEnvFileFormatRaw:
    """Every compose env_file reference to backend/.env.docker must use the
    long syntax with ``format: raw`` (Compose >= 2.30).

    Drift trigger: compose interpolates $-sequences inside env-file values by
    default, silently corrupting literal secrets. Real incident 2026-07-03:
    myrecipes' SEED_ADMIN_PASSWORD_HASH ($2b$12$<salt+digest>) had its
    $<alnum-run> substituted to blank (compose logged "variable is not set —
    defaulting to a blank string"), the api booted with a non-bcrypt hash,
    SeedAdminInvalidHashError crash-looped the container, and the deploy had
    to be rolled back. ``format: raw`` declares the whole file literal,
    protecting seeder-written AND hand-edited values.
    """

    def test_env_file_entries_use_format_raw(self, app: str) -> None:
        compose_src = _read("apps", app, "docker-compose.yml")
        assert "env_file: backend/.env.docker" not in compose_src, (
            f"{app}/docker-compose.yml uses short-syntax env_file, which lets "
            f"compose interpolate $-sequences in values (corrupts bcrypt hashes "
            f"like SEED_ADMIN_PASSWORD_HASH). Use the long syntax with "
            f"`format: raw` — edit infra/templates/docker-compose.yml.j2 and "
            f"re-render via `python -m platform_shared.infra.render --all`."
        )
        refs = compose_src.count("backend/.env.docker")
        raw_refs = len(
            re.findall(r"- path: backend/\.env\.docker\n\s+format: raw", compose_src)
        )
        assert refs > 0 and raw_refs == refs, (
            f"{app}/docker-compose.yml: {refs} env_file reference(s) to "
            f"backend/.env.docker but only {raw_refs} carry `format: raw`. "
            f"Every entry must disable interpolation — edit "
            f"infra/templates/docker-compose.yml.j2 and re-render."
        )


# Third-party packages platform_shared declares only as a dev extra. An app
# that imports one must pin it itself: production images install the app's
# requirements.txt plus platform_shared WITHOUT extras, so CI (which installs
# dev extras) passes while the container crashes with ImportError at boot.
# Near-incident 2026-09-30: mylanguagetutor imported anthropic undeclared.
_SHARED_DEV_ONLY_IMPORTS = ("anthropic",)


@pytest.mark.parametrize("app", _ALL_APPS)
class TestAppDeclaresItsThirdPartyImports:
    def test_dev_only_shared_deps_are_declared_by_importing_app(self, app: str) -> None:
        app_dir = _REPO_ROOT / "apps" / app / "backend" / "app"
        requirements = _read("apps", app, "backend", "requirements.txt")
        for package in _SHARED_DEV_ONLY_IMPORTS:
            import_re = re.compile(rf"^\s*(?:import|from)\s+{package}\b", re.MULTILINE)
            importers = [
                p.relative_to(_REPO_ROOT).as_posix()
                for p in app_dir.rglob("*.py")
                if import_re.search(p.read_text(encoding="utf-8"))
            ]
            if not importers:
                continue
            assert re.search(rf"^{package}==", requirements, re.MULTILINE), (
                f"{app} imports {package} ({importers[0]}) but "
                f"apps/{app}/backend/requirements.txt does not pin it. Add it to "
                f"pyproject.toml, run `uv lock`, then `uv export --format "
                f"requirements-txt --no-hashes --no-emit-project --output-file "
                f"requirements.txt`."
            )


class TestEnvExampleSmtpHost:
    @pytest.mark.parametrize(
        "env_example",
        [*(("apps", app, "backend", ".env.docker.example") for app in _ALL_APPS),
         ("infra", "templates", "scaffold", "backend", ".env.docker.example")],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_env_example_with_smtp_email_sets_an_smtp_host(self, env_example: tuple[str, ...]) -> None:
        """check_email_configured refuses to boot with EMAIL_BACKEND=smtp and no SMTP_HOST,
        so an env file seeded from this template must already carry one."""
        values = dict(_ENV_LINE.findall(_read(*env_example)))
        if values.get("EMAIL_BACKEND") != "smtp":
            pytest.skip("EMAIL_BACKEND is not smtp")
        assert values.get("SMTP_HOST", "").strip(), (
            f"{'/'.join(env_example)} sets EMAIL_BACKEND=smtp, so it must set SMTP_HOST "
            "(e.g. SMTP_HOST=smtp.gmail.com)."
        )


class TestLogSearchCollectsEveryApp:
    """infra/logging/vector.yaml stores only the compose projects it names."""

    def test_the_allowlist_is_every_app_and_the_log_stack(self) -> None:
        config = (_REPO_ROOT / "infra" / "logging" / "vector.yaml").read_text(encoding="utf-8")
        allowed = re.search(r"includes\(\[([^\]]*)\], project\)", config)
        assert allowed, "vector.yaml has no compose project allowlist"
        apps = {path.name for path in (_REPO_ROOT / "apps").iterdir() if path.is_dir()}
        assert set(re.findall(r'"([^"]+)"', allowed[1])) == apps | {"myfreeapps-logging"}


# MyBookkeeper's app/cli is a namespace of runnable modules (python -m app.cli.seed), not a command line.
# An app with no app/cli has no command to run; the scaffold always has one, so a new app starts with it.
_CLI_PACKAGE_BACKENDS = [
    backend
    for backend in [("apps", app, "backend") for app in _ALL_APPS if app != "mybookkeeper"] + [_SCAFFOLD_BACKEND]
    if _REPO_ROOT.joinpath(*backend, "app", "cli").is_dir() or backend == _SCAFFOLD_BACKEND
]


@pytest.mark.parametrize("backend", _CLI_PACKAGE_BACKENDS, ids=lambda backend: "/".join(backend))
def test_a_backends_cli_package_can_be_run_with_python_dash_m(backend: tuple[str, ...]) -> None:
    """``app.cli`` is a package, so ``python -m app.cli`` (the documented command) needs ``__main__.py``."""
    cli = _REPO_ROOT.joinpath(*backend, "app", "cli")
    assert (cli / "__init__.py").exists(), f"{'/'.join(backend)} has no app/cli package"
    assert (cli / "__main__.py").exists(), (
        f"{cli} has no __main__.py, so `python -m app.cli <command>` fails with "
        "\"'app.cli' is a package and cannot be directly executed\". Copy the scaffold's."
    )

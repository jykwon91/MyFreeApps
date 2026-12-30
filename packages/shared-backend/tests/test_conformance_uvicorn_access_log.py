"""Conformance: nothing that serves an API leaves uvicorn's access log on.

uvicorn's ``uvicorn.access`` logger prints ``"GET <raw path> HTTP/1.1" 200`` for every
request, and some paths carry a secret (a calendar feed token, an invite token, a share
link), so the token would land in the container's stdout and everything that ingests it.
``RequestAuditMiddleware`` already writes one line per request with the route template
instead of the raw path, so every uvicorn start runs with ``--no-access-log`` (or
``access_log=False``): the Dockerfiles, the compose files, the systemd units, backend
scripts and the scaffold new apps are made from.

Known gap the flag does not close: uvicorn logs a websocket handshake
(``"WebSocket /path" [accepted]``) through ``uvicorn.error`` with the raw path. No backend
serves a websocket, and ``test_no_backend_serves_a_websocket_with_a_path_parameter``
keeps a secret-bearing one from arriving unnoticed.
"""
from __future__ import annotations

import ast
import json
import re
import shlex
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
import yaml

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND

_NO_ACCESS_LOG = "--no-access-log"
_ACCESS_LOG_FLAGS = {_NO_ACCESS_LOG, "--access-log"}
# An ASGI app given as ``module:attribute``; a uvicorn call without one is not a server.
_APP_SPEC = re.compile(r"^[\w.]+:\w+$")
# Shell words that end one command and start the next.
_SHELL_SEPARATORS = {"&&", "||", ";", "|", "&"}
_DOCKERFILE_INSTRUCTION = re.compile(r"^\s*(CMD|ENTRYPOINT|RUN)\s+(.*)$", re.IGNORECASE | re.DOTALL)
# Re-enables the access log from code, whatever the command line says.
_ACCESS_LOGGER_TOUCHED = re.compile(r"""["']uvicorn\.access["']""")
# Where an app keeps the files that start its processes, relative to ``apps/<app>``.
_START_FILE_GLOBS = ("docker/*", "docker-compose*.yml", "deploy/*", "scripts/**/*", "backend/**/*")
_SKIPPED_SUFFIXES = {".md", ".py", ".ts", ".tsx", ".js", ".json", ".lock", ".txt", ".png", ".jpg", ".webp", ".mp4", ".csv"}
_SKIPPED_DIRS = {"node_modules", ".venv", "tests", "__pycache__", ".pytest_cache"}
_WEBSOCKET_ROUTE_CALLS = {"websocket", "websocket_route", "add_api_websocket_route", "add_websocket_route", "WebSocketRoute", "APIWebSocketRoute"}

_SCAFFOLD_DIR = ("infra", "templates", "scaffold")


# ---------------------------------------------------------------- finding commands


def _logical_lines(text: str) -> list[str]:
    """Lines with backslash continuations joined."""
    return text.replace("\\\n", " ").splitlines()


def _words(command: str) -> list[str]:
    try:
        return shlex.split(command, comments=True)
    except ValueError:
        return command.split()


def _dockerfile_argvs(text: str) -> Iterator[list[str]]:
    for line in _logical_lines(text):
        match = _DOCKERFILE_INSTRUCTION.match(line)
        if not match:
            continue
        body = match.group(2).strip()
        if body.startswith("["):
            yield [str(word) for word in json.loads(body)]
        else:
            yield _words(body)


def _compose_argvs(text: str) -> Iterator[list[str]]:
    services = (yaml.safe_load(text) or {}).get("services") or {}
    for service in services.values():
        for key in ("entrypoint", "command"):
            value: Any = (service or {}).get(key)
            if isinstance(value, list):
                yield [str(word) for word in value]
            elif isinstance(value, str):
                yield _words(value)


def _text_argvs(text: str) -> Iterator[list[str]]:
    """Any other start file (shell, systemd unit, template): every line read as shell words."""
    for line in _logical_lines(text):
        yield [word.strip("[]\"',") for word in _words(line)]


def _argvs(path: Path, text: str) -> Iterator[list[str]]:
    if "Dockerfile" in path.name and path.suffix != ".dockerignore":
        yield from _dockerfile_argvs(text)
    elif path.name.startswith("docker-compose") and path.suffix in {".yml", ".yaml"}:
        yield from _compose_argvs(text)
    else:
        yield from _text_argvs(text)


def _is_uvicorn(words: list[str], i: int) -> bool:
    """``uvicorn`` (a path or ``ExecStart=`` value too) or ``-m uvicorn``, counted once."""
    word = words[i].rsplit("=", 1)[-1]
    if word == "-m":
        return i + 1 < len(words) and words[i + 1] == "uvicorn"
    follows_dash_m = i > 0 and words[i - 1] == "-m"
    return word.rsplit("/", 1)[-1] == "uvicorn" and not follows_dash_m


def uvicorn_server_args(argv: list[str]) -> list[list[str]]:
    """The arguments of each uvicorn server started by one command line."""
    found = []
    for i in range(len(argv)):
        if not _is_uvicorn(argv, i):
            continue
        start = i + 2 if argv[i] == "-m" else i + 1
        args: list[str] = []
        for word in argv[start:]:
            if word in _SHELL_SEPARATORS:
                break
            args.append(word)
        if any(_APP_SPEC.match(word) for word in args):
            found.append(args)
    return found


def access_log_off(args: list[str]) -> bool:
    """uvicorn's CLI takes the last of ``--access-log`` / ``--no-access-log``."""
    flags = [word for word in args if word in _ACCESS_LOG_FLAGS]
    return bool(flags) and flags[-1] == _NO_ACCESS_LOG


def _skipped(path: Path, root: Path) -> bool:
    return bool(_SKIPPED_DIRS.intersection(path.relative_to(root).parts)) or path.suffix in _SKIPPED_SUFFIXES


def start_files(repo_root: Path, apps: list[str]) -> list[Path]:
    files = [
        path
        for app in apps
        for pattern in _START_FILE_GLOBS
        for path in (repo_root / "apps" / app).glob(pattern)
        if not _skipped(path, repo_root / "apps" / app)
    ]
    templates = repo_root / "infra" / "templates"
    files += [path for path in templates.rglob("*") if not _skipped(path, templates)]
    return sorted({path for path in files if path.is_file()})


def _read_text(path: Path) -> str | None:
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return None


def uvicorn_commands(repo_root: Path, apps: list[str]) -> list[tuple[str, list[str]]]:
    commands = []
    for path in start_files(repo_root, apps):
        text = _read_text(path)
        if text is None or "uvicorn" not in text:
            continue
        for argv in _argvs(path, text):
            commands += [(str(path.relative_to(repo_root)), args) for args in uvicorn_server_args(argv)]
    return commands


# ---------------------------------------------------------------- python sources


def _python_sources(root: Path) -> list[Path]:
    return [path for path in sorted(root.rglob("*.py")) if not _SKIPPED_DIRS.intersection(path.relative_to(root).parts)]


def uvicorn_run_without_access_log_off(source: str) -> list[int]:
    """Lines of ``uvicorn.run(...)`` / ``uvicorn.Config(...)`` calls that leave the access log on."""
    tree = ast.parse(source)
    imported = {
        alias.asname or alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom) and node.module == "uvicorn"
        for alias in node.names
        if alias.name in {"run", "Config"}
    }
    module_names = {
        alias.asname or alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.Import)
        for alias in node.names
        if alias.name == "uvicorn"
    }
    offenders = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        func = node.func
        is_uvicorn_call = (
            isinstance(func, ast.Attribute) and func.attr in {"run", "Config"}
            and isinstance(func.value, ast.Name) and func.value.id in module_names
        ) or (isinstance(func, ast.Name) and func.id in imported)
        access_log_off = any(
            kw.arg == "access_log" and isinstance(kw.value, ast.Constant) and kw.value.value is False for kw in node.keywords
        )
        if is_uvicorn_call and not access_log_off:
            offenders.append(node.lineno)
    return offenders


def access_logger_offenders(root: Path) -> list[str]:
    return [str(path) for path in _python_sources(root) if _ACCESS_LOGGER_TOUCHED.search(path.read_text(encoding="utf-8"))]


def websocket_routes_with_path_params(source: str) -> list[str]:
    """Websocket routes whose path has a parameter: uvicorn logs the raw handshake path."""
    found = []
    for node in ast.walk(ast.parse(source)):
        if not isinstance(node, ast.Call) or not node.args:
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else getattr(node.func, "id", "")
        path = node.args[0]
        if name in _WEBSOCKET_ROUTE_CALLS and isinstance(path, ast.Constant) and "{" in str(path.value):
            found.append(str(path.value))
    return found


_BACKENDS = [*(("apps", app, "backend") for app in _ALL_APPS), _SCAFFOLD_BACKEND, ("packages", "shared-backend", "platform_shared")]
_BACKEND_IDS = [*_ALL_APPS, "scaffold", "platform_shared"]


# ---------------------------------------------------------------- the checks


_COMMANDS = uvicorn_commands(_REPO_ROOT, _ALL_APPS)


@pytest.mark.parametrize(("file", "args"), _COMMANDS, ids=[f"{file}:{i}" for i, (file, _) in enumerate(_COMMANDS)])
def test_every_uvicorn_command_turns_off_the_access_log(file: str, args: list[str]) -> None:
    assert access_log_off(args), (
        f"{file} runs uvicorn without {_NO_ACCESS_LOG}: its access line prints the raw request path, "
        f"and some paths carry tokens. Add {_NO_ACCESS_LOG}; RequestAuditMiddleware logs each request. {args!r}"
    )


@pytest.mark.parametrize(
    "dockerfile",
    [*(("apps", app, "docker", "backend.Dockerfile") for app in _ALL_APPS), (*_SCAFFOLD_DIR, "docker", "backend.Dockerfile")],
    ids=[*_ALL_APPS, "scaffold"],
)
def test_the_scan_finds_each_backend_images_command(dockerfile: tuple[str, ...]) -> None:
    """Otherwise a command the scan stops reading would pass the check above unseen."""
    assert "/".join(dockerfile) in {file for file, _ in _COMMANDS}, f"no uvicorn command read in {'/'.join(dockerfile)}"


@pytest.mark.parametrize("backend", _BACKENDS, ids=_BACKEND_IDS)
def test_no_python_starts_uvicorn_with_the_access_log_on(backend: tuple[str, ...]) -> None:
    root = _REPO_ROOT.joinpath(*backend)
    offenders = {
        str(path.relative_to(_REPO_ROOT)): lines
        for path in _python_sources(root)
        if "uvicorn" in (source := path.read_text(encoding="utf-8")) and (lines := uvicorn_run_without_access_log_off(source))
    }
    assert offenders == {}, f"uvicorn.run/Config without access_log=False: {offenders}"


@pytest.mark.parametrize("backend", _BACKENDS, ids=_BACKEND_IDS)
def test_no_backend_configures_the_uvicorn_access_logger(backend: tuple[str, ...]) -> None:
    offenders = access_logger_offenders(_REPO_ROOT.joinpath(*backend))
    assert offenders == [], f"{offenders} configure the uvicorn.access logger, which can turn the raw-path access log back on"


@pytest.mark.parametrize("backend", _BACKENDS, ids=_BACKEND_IDS)
def test_no_backend_serves_a_websocket_with_a_path_parameter(backend: tuple[str, ...]) -> None:
    """uvicorn logs a websocket handshake with the raw path even with --no-access-log."""
    offenders = {
        str(path.relative_to(_REPO_ROOT)): routes
        for path in _python_sources(_REPO_ROOT.joinpath(*backend))
        if (routes := websocket_routes_with_path_params(path.read_text(encoding="utf-8")))
    }
    assert offenders == {}, (
        f"{offenders}: uvicorn writes a websocket's raw path to stdout; keep secrets out of websocket "
        "paths or stop uvicorn.error logging the handshake before adding one"
    )


# ---------------------------------------------------------------- the scan reads each form


def _offending(path: Path, text: str) -> list[list[str]]:
    return [args for argv in _argvs(path, text) for args in uvicorn_server_args(argv) if not access_log_off(args)]


def test_m1_dockerfile_exec_form_with_cmd_on_its_own_line() -> None:
    dockerfile = Path("backend.Dockerfile")
    assert _offending(dockerfile, 'CMD ["uvicorn", "app.main:app", "--port", "8000"]\n')
    assert _offending(dockerfile, 'CMD [ \\\n  "uvicorn", "app.main:app", \\\n  "--port", "8000" ]\n')
    assert not _offending(dockerfile, 'CMD [ \\\n  "uvicorn", "app.main:app", \\\n  "--no-access-log" ]\n')


def test_m2_dockerfile_shell_form() -> None:
    assert _offending(Path("Dockerfile"), "CMD exec uvicorn app.main:app --port 8000\n")
    assert not _offending(Path("Dockerfile"), "CMD exec uvicorn app.main:app --no-access-log\n")


def test_m3_compose_command_as_a_yaml_list_or_string() -> None:
    compose = Path("docker-compose.dev.yml")
    as_list = "services:\n  api:\n    command:\n      - uvicorn\n      - app.main:app\n      - --reload\n"
    assert _offending(compose, as_list)
    assert not _offending(compose, as_list + "      - --no-access-log\n")
    assert _offending(compose, "services:\n  api:\n    command: uvicorn app.main:app --reload\n")


def test_m4_options_before_the_app() -> None:
    assert _offending(Path("Dockerfile"), 'CMD ["uvicorn", "--port", "8000", "app.main:app"]\n')
    assert not _offending(Path("Dockerfile"), 'CMD ["uvicorn", "--no-access-log", "--port", "8000", "app.main:app"]\n')
    # The last of the two flags wins.
    assert _offending(Path("Dockerfile"), 'CMD ["uvicorn", "app.main:app", "--no-access-log", "--access-log"]\n')
    assert not _offending(Path("Dockerfile"), 'CMD ["uvicorn", "app.main:app", "--access-log", "--no-access-log"]\n')
    assert _offending(Path("run.sh"), "python -m uvicorn --workers 2 app.main:app && echo done --no-access-log\n")


def test_m5_a_script_under_backend_is_scanned(tmp_path: Path) -> None:
    script = tmp_path / "apps" / "demo" / "backend" / "scripts" / "serve.sh"
    script.parent.mkdir(parents=True)
    script.write_text("#!/bin/sh\nexec .venv/bin/uvicorn app.main:app --port 9000\n", encoding="utf-8")
    unit = tmp_path / "apps" / "demo" / "deploy" / "api.service"
    unit.parent.mkdir(parents=True)
    unit.write_text("ExecStart=/srv/demo/.venv/bin/uvicorn app.main:app --workers 2\n", encoding="utf-8")
    (tmp_path / "infra" / "templates").mkdir(parents=True)
    found = uvicorn_commands(tmp_path, ["demo"])
    assert [file for file, _ in found] == ["apps/demo/backend/scripts/serve.sh", "apps/demo/deploy/api.service"]
    assert not any(access_log_off(args) for _, args in found)


def test_m6_uvicorn_run_in_python() -> None:
    assert uvicorn_run_without_access_log_off("import uvicorn\nuvicorn.run('app.main:app', port=8000)\n") == [2]
    assert uvicorn_run_without_access_log_off("from uvicorn import run\nrun(app)\n") == [2]
    assert uvicorn_run_without_access_log_off("import uvicorn\nuvicorn.Config(app, access_log=True)\n") == [2]
    assert uvicorn_run_without_access_log_off("import uvicorn as uv\nuv.run(app)\n") == [2]
    assert uvicorn_run_without_access_log_off("import uvicorn\nuvicorn.run(app, access_log=False)\n") == []


def test_m7_comments_and_dependency_pins_are_not_commands() -> None:
    assert _offending(Path("docker-compose.yml.j2"), "    # uvicorn request wait + tracked-task drain + margin\n") == []
    assert _offending(Path("requirements.in"), "uvicorn[standard]>=0.30\n") == []
    assert _offending(Path("run.sh"), "uvicorn --version\n") == []


def test_m10_shared_code_touching_the_access_logger(tmp_path: Path) -> None:
    module = tmp_path / "platform_shared" / "core" / "log_setup.py"
    module.parent.mkdir(parents=True)
    module.write_text('import logging\nlogging.getLogger("uvicorn.access").propagate = True\n', encoding="utf-8")
    assert access_logger_offenders(tmp_path / "platform_shared") == [str(module)]
    module.write_text('LOGGING = {"loggers": {"uvicorn.error": {"level": "INFO"}}}\n', encoding="utf-8")
    assert access_logger_offenders(tmp_path / "platform_shared") == []


def test_m11_websocket_route_with_a_path_parameter() -> None:
    assert websocket_routes_with_path_params('@router.websocket("/feeds/{token}")\nasync def f(ws): ...\n') == ["/feeds/{token}"]
    assert websocket_routes_with_path_params('app.add_api_websocket_route("/live/{id}", f)\n') == ["/live/{id}"]
    assert websocket_routes_with_path_params('@router.websocket("/live")\nasync def f(ws): ...\n') == []

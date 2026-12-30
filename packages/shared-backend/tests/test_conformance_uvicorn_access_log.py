"""Conformance: no backend start command leaves uvicorn's access log on.

uvicorn's ``uvicorn.access`` logger prints ``"GET <raw path> HTTP/1.1" 200`` for every
request, and some paths carry a secret (a calendar feed token, an invite token, a share
link), so the token would land in the container's stdout and everything that ingests it.
``RequestAuditMiddleware`` already writes one line per request with the route template
instead of the raw path, so every command that serves an API runs uvicorn with
``--no-access-log``: the Dockerfiles, the compose files, the systemd units and the scaffold
new apps are made from.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND

# ``uvicorn`` run as a command with an ``module:attr`` app: exec form (``"uvicorn", "app.main:app"``)
# or shell form (``.venv/bin/uvicorn app.main:app``, ``python -m uvicorn app.main:app``).
_UVICORN_COMMAND = re.compile(r"""(?<![\w.-])uvicorn["']?\s*,?\s*["']?[\w.]+:\w+""", re.MULTILINE)
_NO_ACCESS_LOG = "--no-access-log"
# Re-enables the access log from app code, whatever the command line says.
_ACCESS_LOGGER_TOUCHED = re.compile(r"""["']uvicorn\.access["']""")

# Where an app keeps the files that start its processes.
_START_FILE_GLOBS = ("docker/*", "docker-compose*.yml", "deploy/*", "scripts/*")


def _start_files() -> list[Path]:
    files = [path for app in _ALL_APPS for pattern in _START_FILE_GLOBS for path in (_REPO_ROOT / "apps" / app).glob(pattern)]
    templates = _REPO_ROOT / "infra" / "templates"
    files += [path for path in templates.rglob("*") if "node_modules" not in path.parts]
    return sorted(path for path in files if path.is_file() and path.suffix not in {".md", ".py", ".ts", ".tsx", ".json"})


def uvicorn_commands(text: str) -> list[str]:
    """Each uvicorn command in a start file, with its arguments (an exec-form list may span lines)."""
    text = text.replace("\\\n", " ")
    commands = []
    for match in _UVICORN_COMMAND.finditer(text):
        line_end = text.find("\n", match.start())
        end = len(text) if line_end == -1 else line_end
        line_start = text.rfind("\n", 0, match.start()) + 1
        if text.count("[", line_start, end) > text.count("]", line_start, end):
            end = text.find("]", match.start()) + 1 or len(text)
        commands.append(text[match.start():end].strip())
    return commands


def _relative(path: Path) -> str:
    return str(path.relative_to(_REPO_ROOT))


_COMMANDS = [(_relative(path), command) for path in _start_files() for command in uvicorn_commands(path.read_text(encoding="utf-8"))]


@pytest.mark.parametrize(("file", "command"), _COMMANDS, ids=[f"{file}:{i}" for i, (file, _) in enumerate(_COMMANDS)])
def test_every_uvicorn_command_turns_off_the_access_log(file: str, command: str) -> None:
    assert _NO_ACCESS_LOG in command, (
        f"{file} runs uvicorn without {_NO_ACCESS_LOG}: its access line prints the raw request path, "
        f"and some paths carry tokens. Add {_NO_ACCESS_LOG}; RequestAuditMiddleware logs each request. {command!r}"
    )


@pytest.mark.parametrize(
    "dockerfile",
    [*(("apps", app, "docker", "backend.Dockerfile") for app in _ALL_APPS), ("infra", "templates", "scaffold", "docker", "backend.Dockerfile")],
    ids=[*_ALL_APPS, "scaffold"],
)
def test_the_scan_finds_each_backend_images_command(dockerfile: tuple[str, ...]) -> None:
    """Otherwise a command the pattern stops reading would pass the check above unseen."""
    assert "/".join(dockerfile) in {file for file, _ in _COMMANDS}, f"no uvicorn command read in {'/'.join(dockerfile)}"


@pytest.mark.parametrize(
    "backend",
    [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
    ids=[*_ALL_APPS, "scaffold"],
)
def test_no_backend_configures_the_uvicorn_access_logger(backend: tuple[str, ...]) -> None:
    root = _REPO_ROOT.joinpath(*backend)
    offenders = [
        _relative(path)
        for path in sorted(root.rglob("*.py"))
        if ".venv" not in path.parts
        and "tests" not in path.relative_to(root).parts
        and _ACCESS_LOGGER_TOUCHED.search(path.read_text(encoding="utf-8"))
    ]
    assert offenders == [], f"{offenders} configure the uvicorn.access logger, which can turn the raw-path access log back on"


def test_the_scan_reads_each_command_form() -> None:
    assert uvicorn_commands('CMD ["uvicorn", "app.main:app", "--port", "8000"]') == ['uvicorn", "app.main:app", "--port", "8000"]']
    assert uvicorn_commands('    command: ["uvicorn", "app.main:app",\n      "--no-access-log"]\n') == [
        'uvicorn", "app.main:app",\n      "--no-access-log"]'
    ]
    assert uvicorn_commands("ExecStart=/srv/x/.venv/bin/uvicorn app.main:app --workers 2\nRestart=always\n") == [
        "uvicorn app.main:app --workers 2"
    ]
    assert uvicorn_commands("python -m uvicorn app.main:app \\\n  --no-access-log\n") == ["uvicorn app.main:app    --no-access-log"]
    assert uvicorn_commands("    # uvicorn request wait + tracked-task drain + margin\n") == []
    assert uvicorn_commands("uvicorn[standard]>=0.30\n") == []


def test_the_logger_check_reads_a_logging_config() -> None:
    assert _ACCESS_LOGGER_TOUCHED.search('logging.getLogger("uvicorn.access").propagate = True')
    assert _ACCESS_LOGGER_TOUCHED.search("LOGGING = {'loggers': {'uvicorn.access': {'level': 'INFO'}}}")
    assert not _ACCESS_LOGGER_TOUCHED.search('logging.getLogger("uvicorn.error")')

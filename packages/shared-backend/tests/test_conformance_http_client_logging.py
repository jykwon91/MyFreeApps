"""Conformance: no backend turns httpx's request-line logging back on.

``init_sentry`` raises the ``httpx``, ``httpx2``, ``httpcore`` and ``httpcore2`` loggers to WARNING, so
the ``HTTP Request: GET <url>`` line, with the URL's secret path and query, is never
logged or sent to Sentry as a breadcrumb. An app that lowers one of them undoes that for
every call it makes.
"""
from __future__ import annotations

import importlib.util
import logging
import re
from collections.abc import Iterator
from unittest.mock import patch

import pytest

from platform_shared.core.http_client_logging import HTTP_CLIENT_LOGGER_NAMES, quiet_http_client_loggers
from platform_shared.core.observability import init_sentry
from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND

# A level set by name, or logging reconfigured wholesale (``dictConfig`` replaces the levels
# ``init_sentry`` set); the runtime tests below cover what this can't read.
_LOWERED = re.compile(r"""getLogger\(\s*["'](?:httpx2?|httpcore2?)(?:\.[\w.]*)?["']\s*\)\s*\.setLevel|\bdictConfig\(""")


def _backend_sources(backend: tuple[str, ...]) -> list[str]:
    root = _REPO_ROOT.joinpath(*backend)
    return [str(path) for path in sorted(root.rglob("*.py")) if ".venv" not in path.parts and "tests" not in path.relative_to(root).parts]


@pytest.mark.parametrize(
    "backend",
    [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
    ids=[*_ALL_APPS, "scaffold"],
)
def test_no_backend_sets_an_http_client_logger_level(backend: tuple[str, ...]) -> None:
    offenders = [path for path in _backend_sources(backend) if _LOWERED.search(open(path, encoding="utf-8").read())]
    assert offenders == []


def test_the_check_reads_a_logger_level_being_set() -> None:
    assert _LOWERED.search('logging.getLogger("httpx").setLevel(logging.INFO)')
    assert _LOWERED.search("logging.getLogger('httpcore.http11').setLevel(10)")
    assert _LOWERED.search("logging.config.dictConfig(LOGGING)")
    assert not _LOWERED.search('logging.getLogger("httpx_extras").setLevel(10)')


@pytest.fixture
def http_client_logger_levels() -> Iterator[None]:
    saved = {name: logging.getLogger(name).level for name in HTTP_CLIENT_LOGGER_NAMES}
    for name in HTTP_CLIENT_LOGGER_NAMES:
        logging.getLogger(name).setLevel(logging.DEBUG)
    yield
    for name, level in saved.items():
        logging.getLogger(name).setLevel(level)


def _levels() -> dict[str, int]:
    return {name: logging.getLogger(name).getEffectiveLevel() for name in HTTP_CLIENT_LOGGER_NAMES}


def test_every_installed_http_client_library_has_its_logger_named() -> None:
    installed = [name for name in ("httpx", "httpx2", "httpcore", "httpcore2") if importlib.util.find_spec(name)]
    assert set(installed) <= set(HTTP_CLIENT_LOGGER_NAMES)


@pytest.mark.usefixtures("http_client_logger_levels")
def test_quieting_raises_every_http_client_logger_to_warning() -> None:
    quiet_http_client_loggers()
    assert _levels() == dict.fromkeys(HTTP_CLIENT_LOGGER_NAMES, logging.WARNING)


@pytest.mark.usefixtures("http_client_logger_levels")
def test_init_sentry_with_no_dsn_quiets_them() -> None:
    init_sentry(dsn="", environment="test")
    assert _levels() == dict.fromkeys(HTTP_CLIENT_LOGGER_NAMES, logging.WARNING)


@pytest.mark.usefixtures("http_client_logger_levels")
def test_init_sentry_with_a_dsn_quiets_them() -> None:
    with patch("platform_shared.core.observability.sentry_sdk.init"):
        init_sentry(dsn="https://public@example.invalid/1", environment="test")
    assert _levels() == dict.fromkeys(HTTP_CLIENT_LOGGER_NAMES, logging.WARNING)

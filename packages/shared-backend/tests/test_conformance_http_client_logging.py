"""Conformance: no backend turns httpx's request-line logging back on.

``init_sentry`` raises the ``httpx``, ``httpx2`` and ``httpcore`` loggers to WARNING, so
the ``HTTP Request: GET <url>`` line, with the URL's secret path and query, is never
logged or sent to Sentry as a breadcrumb. An app that lowers one of them undoes that for
every call it makes.
"""
from __future__ import annotations

import logging
import re

import pytest

from platform_shared.core.http_client_logging import quiet_http_client_loggers
from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND

_LOWERED = re.compile(r"""getLogger\(\s*["'](?:httpx2?|httpcore)(?:\.[\w.]*)?["']\s*\)\s*\.setLevel""")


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
    assert not _LOWERED.search('logging.getLogger("httpx_extras").setLevel(10)')


def test_quieting_raises_every_http_client_logger_to_warning() -> None:
    names = ("httpx", "httpx2", "httpcore")
    saved = {name: logging.getLogger(name).level for name in names}
    try:
        for name in names:
            logging.getLogger(name).setLevel(logging.DEBUG)
        quiet_http_client_loggers()
        assert {name: logging.getLogger(name).level for name in names} == {name: logging.WARNING for name in names}
    finally:
        for name, level in saved.items():
            logging.getLogger(name).setLevel(level)

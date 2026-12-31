"""A path carrying `/api` twice is refused at the edge, before the API sees it.

Caddy strips `/api`, and every app runs `FastAPI(root_path="/api")`, under which Starlette
strips a leading `/api` again. So `/api/api/errors` was answered as `/errors` while each
Caddy rule keyed on the public path missed it: the 64 KB error-report body cap
(`request_body /api/errors`) gave way to the general 30 MB one, and the docs block did not
match `/api/api/docs`. The template refuses the doubled prefix in a `handle` listed before
the API proxy.

The real-Caddy tests run each app's rendered Caddyfile in front of a recording upstream.
The binary is the checksum-pinned release ci-shared-backend.yml installs (CADDY_BIN); without
it they skip locally, and test_caddyfile_validates.py fails CI when it is missing.
"""
from __future__ import annotations

import http.client
import http.server
import os
import re
import shutil
import socket
import subprocess
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import ClassVar

import pytest
import yaml
from fastapi import FastAPI
from fastapi.testclient import TestClient

from platform_shared.infra import new_app as _new_app

_REPO_ROOT = Path(__file__).resolve().parents[3]
_APP_DIRS = sorted(p.parent.parent for p in (_REPO_ROOT / "apps").glob("*/docker/Caddyfile.docker"))
_CADDY_BIN = os.environ.get("CADDY_BIN")
_REFUSAL = re.compile(
    r"^(?P<pad>[ ]*)@double_api_prefix path /api/api /api/api/\*\n"
    r"(?P=pad)handle @double_api_prefix \{\n(?P=pad)    respond 404\n(?P=pad)\}",
    re.MULTILINE,
)
_API_HANDLE = re.compile(r"^\s*handle /api/\* \{", re.MULTILINE)
_API_UPSTREAM = re.compile(r"reverse_proxy api:\d+ ")
_ERRORS_CAP = "request_body /api/errors {"
_OVER_ERRORS_CAP = b"x" * (100 * 1000)


def _name(app_dir: Path) -> str:
    return app_dir.name


def _assert_refused_before_proxy(text: str, where: str) -> None:
    refusal = _REFUSAL.search(text)
    api = _API_HANDLE.search(text)
    assert refusal and api, f"{where}: the `@double_api_prefix` 404 handle or `handle /api/*` is missing"
    assert refusal.start() < api.start(), f"{where}: the `@double_api_prefix` handle must come before `handle /api/*`"


def test_apps_are_discovered() -> None:
    assert len(_APP_DIRS) >= 6


def test_root_path_strips_a_second_api_prefix() -> None:
    """Why the edge must refuse it: what Caddy forwards for `/api/api/version` reaches `/version`."""
    app = FastAPI(root_path="/api")

    @app.get("/version")
    def version() -> dict[str, str]:
        return {"version": "1"}

    assert TestClient(app).get("/api/version").status_code == 200


@pytest.mark.parametrize("app_dir", _APP_DIRS, ids=_name)
def test_rendered_caddyfile_refuses_the_doubled_prefix(app_dir: Path) -> None:
    caddyfile = app_dir / "docker" / "Caddyfile.docker"
    _assert_refused_before_proxy(caddyfile.read_text(encoding="utf-8"), str(caddyfile))


def test_a_new_app_refuses_the_doubled_prefix(tmp_path: Path) -> None:
    shutil.copytree(_REPO_ROOT / "infra" / "templates", tmp_path / "infra" / "templates")
    _new_app.scaffold_app(
        slug="prefixtest",
        display_name="PrefixTest",
        api_port=18999,
        caddy_host_port=18998,
        frontend_port=15999,
        repo_root=tmp_path,
        skip_uv=True,
        skip_npm=True,
    )
    caddyfile = tmp_path / "apps" / "prefixtest" / "docker" / "Caddyfile.docker"
    _assert_refused_before_proxy(caddyfile.read_text(encoding="utf-8"), "the scaffolded Caddyfile")


class _Recorder(http.server.BaseHTTPRequestHandler):
    """Stands in for the API: answers 200 with the path Caddy forwarded, and records it."""

    seen: ClassVar[list[str]] = []

    def do_GET(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        self.rfile.read(length)
        _Recorder.seen.append(self.path)
        body = f"UPSTREAM {self.path}".encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_POST = do_GET

    def log_message(self, *args: object) -> None:
        pass


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@pytest.fixture(scope="module")
def upstream() -> Iterator[int]:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Recorder)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_address[1]
    server.shutdown()


def _local_config(text: str, port: int, upstream: int) -> str:
    """The rendered Caddyfile, served on a local port in front of the recorder, admin API off."""
    assert text.count("\n{\n    servers {") == 1 and text.count("\n:80 {\n") == 1
    assert len(_API_UPSTREAM.findall(text)) == 1
    text = text.replace("\n{\n    servers {", "\n{\n    admin off\n    servers {")
    text = text.replace("\n:80 {\n", f"\nhttp://127.0.0.1:{port} {{\n")
    return _API_UPSTREAM.sub(f"reverse_proxy 127.0.0.1:{upstream} ", text)


@pytest.fixture
def caddy(app_dir: Path, upstream: int, tmp_path: Path) -> Iterator[int]:
    assert _CADDY_BIN
    port = _free_port()
    config = tmp_path / "Caddyfile"
    rendered = (app_dir / "docker" / "Caddyfile.docker").read_text(encoding="utf-8")
    config.write_text(_local_config(rendered, port, upstream), encoding="utf-8")
    env = {**os.environ, "DOMAIN": "example.test", "XDG_DATA_HOME": str(tmp_path), "XDG_CONFIG_HOME": str(tmp_path)}
    log_path = tmp_path / "caddy.log"
    with log_path.open("w", encoding="utf-8") as log:
        process = subprocess.Popen(
            [_CADDY_BIN, "run", "--adapter", "caddyfile", "--config", str(config)], env=env, stdout=log, stderr=log
        )
        try:
            deadline = time.monotonic() + 30
            while True:
                assert process.poll() is None, log_path.read_text(encoding="utf-8")
                try:
                    socket.create_connection(("127.0.0.1", port), timeout=1).close()
                    break
                except OSError:
                    assert time.monotonic() < deadline, "caddy did not start listening"
                    threading.Event().wait(0.05)
            yield port
        finally:
            process.terminate()
            process.wait(timeout=10)


def _send(port: int, method: str, path: str, body: bytes | None = None) -> int:
    """Sends the path exactly as written (http.client does not normalise it) and returns the status."""
    _Recorder.seen.clear()
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    headers = {"Content-Type": "application/json"} if body is not None else {}
    connection.request(method, path, body=body, headers=headers)
    status = connection.getresponse().status
    connection.close()
    return status


@pytest.mark.skipif(not _CADDY_BIN, reason="CADDY_BIN not set; CI installs Caddy and sets it")
@pytest.mark.parametrize("app_dir", _APP_DIRS, ids=_name)
def test_doubled_prefix_never_reaches_the_api(app_dir: Path, caddy: int) -> None:
    rendered = (app_dir / "docker" / "Caddyfile.docker").read_text(encoding="utf-8")
    config = yaml.safe_load((app_dir / "app.yaml").read_text(encoding="utf-8"))

    for method, path in [
        ("GET", "/api/api"),
        ("GET", "/api/api/version"),
        ("GET", "/api/api/health"),
        ("GET", "/api/api/docs"),
        ("GET", "/api/api/openapi.json"),
        ("GET", "/api/%61pi/version"),
        ("POST", "/api/api/webhooks/plaid"),
    ]:
        assert _send(caddy, method, path, b"{}" if method == "POST" else None) == 404, f"{method} {path}"
        assert _Recorder.seen == [], f"{method} {path} reached the API as {_Recorder.seen}"

    for method, path, forwarded in [
        ("GET", "/api/version", "/version"),
        ("GET", "/api/health", "/health"),
        ("POST", "/api/webhooks/plaid", "/webhooks/plaid"),
        ("POST", "/api/webhooks/twilio", "/webhooks/twilio"),
        ("POST", "/api/discord/interactions", "/discord/interactions"),
        ("GET", "/api/apiary", "/apiary"),
    ]:
        assert _send(caddy, method, path, b"{}" if method == "POST" else None) == 200, f"{method} {path}"
        assert _Recorder.seen == [forwarded]

    if config.get("block_api_docs"):
        # A dot-segment detour still lands on the docs block (Caddy cleans the path before matching).
        for path in ["/api/docs", "/api/%2e%2e/api/docs", "/api/%2e%2e/api/openapi.json", "/api/%2e%2e/api/redoc"]:
            assert _send(caddy, "GET", path) == 404, path
            assert _Recorder.seen == [], f"{path} reached the API as {_Recorder.seen}"
    else:
        assert _send(caddy, "GET", "/api/docs") == 200
        assert _Recorder.seen == ["/docs"]

    if _ERRORS_CAP in rendered:
        assert _send(caddy, "POST", "/api/errors", b"{}") == 200
        assert _Recorder.seen == ["/errors"]
        assert _send(caddy, "POST", "/api/errors", _OVER_ERRORS_CAP) == 413
        assert _send(caddy, "POST", "/api/api/errors", _OVER_ERRORS_CAP) == 404
        assert _Recorder.seen == []
        # The cap matches the cleaned path, so a dot-segment detour to it is still capped.
        assert _send(caddy, "POST", "/api/%2e%2e/api/errors", _OVER_ERRORS_CAP) == 413

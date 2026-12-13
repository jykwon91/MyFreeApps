"""The host Caddy log-search route in infra/Caddyfile, run on a real caddy.

The route is cut out of the `myfreeapps.org` block and served in front of a fake
upstream. Without a caddy binary (CADDY_BIN or PATH) these skip; the logging job
in ci-landing.yml sets LOG_SEARCH_REQUIRE_TOOLS so a missing binary fails there.
"""
from __future__ import annotations

import http.client
import http.server
import os
import re
import secrets
import shutil
import socket
import subprocess
import threading
import time
from collections.abc import Iterator
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
CADDYFILE = REPO_ROOT / "infra" / "Caddyfile"
CADDY = os.environ.get("CADDY_BIN") or shutil.which("caddy")
TOKEN = secrets.token_hex(32)


def route_config() -> str:
    text = CADDYFILE.read_text(encoding="utf-8")
    block = re.search(r"^myfreeapps\.org \{\n(.*?)^\}", text, re.M | re.S)
    assert block, "infra/Caddyfile has no myfreeapps.org block"
    route = re.search(r"^    @logs_query \{.*?^    handle /select/\* \{.*?^    \}\n", block[1], re.M | re.S)
    assert route, "the myfreeapps.org block has no log-search route"
    return route[0]


def test_route_reads_the_token_at_request_time() -> None:
    """`{$VAR}` is filled in by whoever loads the config; `caddy reload` has no token."""
    route = route_config()
    assert "{env.LOGS_QUERY_TOKEN}" in route and "{$" not in route
    assert "reverse_proxy 127.0.0.1:9428" in route


def test_no_other_site_block_reaches_victorialogs() -> None:
    assert CADDYFILE.read_text(encoding="utf-8").count("127.0.0.1:9428") == 1


if CADDY is None and os.environ.get("LOG_SEARCH_REQUIRE_TOOLS"):
    raise RuntimeError("caddy is required here: set CADDY_BIN")
needs_caddy = pytest.mark.skipif(CADDY is None, reason="no caddy binary")


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class _Upstream(http.server.BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        body = f"UPSTREAM {self.path} auth={self.headers.get('Authorization')}".encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_POST = do_GET

    def log_message(self, *args: object) -> None:
        pass


@pytest.fixture(scope="module")
def upstream() -> Iterator[int]:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Upstream)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_address[1]
    server.shutdown()


def _serve(tmp_path: Path, upstream: int, token: str | None) -> Iterator[int]:
    port = _free_port()
    (tmp_path / "site").mkdir()
    (tmp_path / "site" / "index.html").write_text("LANDING", encoding="utf-8")
    config = tmp_path / "Caddyfile"
    config.write_text(
        "{\n    admin off\n    auto_https off\n}\n"
        f"http://127.0.0.1:{port} {{\n    root * {(tmp_path / 'site').as_posix()}\n"
        + route_config().replace("127.0.0.1:9428", f"127.0.0.1:{upstream}")
        + "    file_server\n}\n",
        encoding="utf-8",
    )
    env = {k: v for k, v in os.environ.items() if k != "LOGS_QUERY_TOKEN"}
    env |= {"XDG_DATA_HOME": str(tmp_path), "XDG_CONFIG_HOME": str(tmp_path)}
    if token is not None:
        env["LOGS_QUERY_TOKEN"] = token
    log = (tmp_path / "caddy.log").open("w", encoding="utf-8")
    process = subprocess.Popen(
        [str(CADDY), "run", "--config", str(config), "--adapter", "caddyfile"], env=env, stdout=log, stderr=log
    )
    try:
        deadline = time.monotonic() + 30
        while True:
            assert process.poll() is None, (tmp_path / "caddy.log").read_text(encoding="utf-8")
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
        log.close()


def _get(
    port: int, path: str, authorization: str | None, method: str = "GET", headers_out: dict[str, str] | None = None
) -> tuple[int, str]:
    # http.client sends the path exactly as written, ".." and all.
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    headers = {} if authorization is None else {"Authorization": authorization}
    connection.request(method, path, headers=headers)
    response = connection.getresponse()
    body = response.read().decode(errors="replace")
    if headers_out is not None:
        headers_out.update({name.lower(): value for name, value in response.getheaders()})
    connection.close()
    return response.status, body


@pytest.fixture(scope="module")
def port(tmp_path_factory: pytest.TempPathFactory, upstream: int) -> Iterator[int]:
    """A caddy that has the token."""
    yield from _serve(tmp_path_factory.mktemp("caddy"), upstream, TOKEN)


@needs_caddy
class TestWithToken:
    @pytest.mark.parametrize("method", ["GET", "POST"])
    def test_query_is_forwarded_without_the_token(self, port: int, method: str) -> None:
        status, body = _get(port, "/select/logsql/query?query=x", f"Bearer {TOKEN}", method)
        assert (status, body) == (200, "UPSTREAM /select/logsql/query?query=x auth=None")

    def test_answers_are_not_to_be_cached(self, port: int) -> None:
        headers: dict[str, str] = {}
        _get(port, "/select/logsql/query", f"Bearer {TOKEN}", headers_out=headers)
        assert headers["cache-control"] == "no-store"

    @pytest.mark.parametrize(
        "authorization",
        [None, "", "Bearer", "Bearer ", "Bearer wrong", TOKEN, f"bearer {TOKEN}", f"Bearer {TOKEN}x", f"Bearer {TOKEN[:-1]}"],
    )
    def test_anything_but_the_exact_token_is_404(self, port: int, authorization: str | None) -> None:
        assert _get(port, "/select/logsql/query", authorization)[0] == 404

    @pytest.mark.parametrize(
        "path",
        [
            "/select/tenant_ids",
            "/select/vmui/",
            "/select/logsql",
            "/select/logsql/",
            "/select/logsql/../tenant_ids",
            "/select/logsql/%2e%2e/tenant_ids",
            "/select/logsql/..%2f..%2finsert%2fjsonline",
            "/insert/../select/logsql/query",
            "/delete/%2e%2e/select/logsql/query",
            "//select/logsql/query",
            "/insert/jsonline",
            "/metrics",
            "/flags",
        ],
    )
    def test_no_other_path_reaches_the_upstream(self, port: int, path: str) -> None:
        status, body = _get(port, path, f"Bearer {TOKEN}")
        assert "UPSTREAM" not in body and status in (308, 404), (status, body)

    def test_the_landing_page_still_serves(self, port: int) -> None:
        assert _get(port, "/", None) == (200, "LANDING")


@needs_caddy
@pytest.mark.parametrize("token", [None, ""], ids=["unset", "empty"])
def test_without_a_token_everything_is_404(tmp_path: Path, upstream: int, token: str | None) -> None:
    server = _serve(tmp_path, upstream, token)
    port = next(server)
    try:
        for authorization in (None, "Bearer", "Bearer ", f"Bearer {TOKEN}", "Bearer {env.LOGS_QUERY_TOKEN}"):
            status, body = _get(port, "/select/logsql/query", authorization)
            assert status == 404 and "UPSTREAM" not in body, (authorization, status, body)
    finally:
        server.close()

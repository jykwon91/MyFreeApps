"""scripts/logs.py: queries, compact output, and the token never leaving the keyring.

The live tests at the bottom need a VictoriaLogs at LOG_SEARCH_VLOGS_URL (the
logging job in ci-landing.yml starts the real stack).
"""
from __future__ import annotations

import http.server
import importlib.util
import io
import json
import os
import sys
import threading
import time
import urllib.parse
import urllib.request
from collections.abc import Iterator
from datetime import datetime, timezone
from pathlib import Path

import pytest

_SPEC = importlib.util.spec_from_file_location("logs_cli", Path(__file__).resolve().parents[1] / "logs.py")
logs = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(logs)

TOKEN = "ab" * 32


class FakeKeyring:
    def __init__(self, token: str | None = TOKEN) -> None:
        self.saved = {} if token is None else {(logs.KEYRING_SERVICE, logs.KEYRING_USER): token}

    def get_password(self, service: str, user: str) -> str | None:
        return self.saved.get((service, user))

    def set_password(self, service: str, user: str, value: str) -> None:
        self.saved[(service, user)] = value


@pytest.fixture
def keyring(monkeypatch: pytest.MonkeyPatch) -> FakeKeyring:
    fake = FakeKeyring()
    monkeypatch.setattr(logs, "_keyring", lambda: fake)
    return fake


class Server:
    def __init__(self) -> None:
        self.requests: list[tuple[str, str, dict[str, str]]] = []
        self.status, self.body, self.headers = 200, "", {}
        outer = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_POST(self) -> None:
                form = dict(urllib.parse.parse_qsl(self.rfile.read(int(self.headers["Content-Length"])).decode()))
                outer.requests.append((self.path, self.headers.get("Authorization", ""), form))
                self.send_response(outer.status)
                for key, value in outer.headers.items():
                    self.send_header(key, value)
                self.send_header("Content-Length", str(len(outer.body.encode())))
                self.end_headers()
                self.wfile.write(outer.body.encode())

            do_GET = do_POST

            def log_message(self, *args: object) -> None:
                pass

        self.http = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.http.server_address[1]}"
        threading.Thread(target=self.http.serve_forever, daemon=True).start()


@pytest.fixture
def server() -> Iterator[Server]:
    fake = Server()
    yield fake
    fake.http.shutdown()


def row(message: str, second: int = 0, app: str = "myjobhunter", level: str = "error") -> dict[str, str]:
    return {"_time": f"2026-01-02T03:04:{second:02d}.5Z", "_msg": message, "app": app, "service": "api", "level": level}


def jsonl(*rows: dict[str, str]) -> str:
    return "".join(json.dumps(item) + "\n" for item in rows)


def test_build_query_keeps_pipes_outside_the_filter_parentheses() -> None:
    assert logs.build_query("mbk", None, "1h", "a or b | stats count()") == '_time:1h app:="mbk" (a or b) | stats count()'
    assert logs.build_query(None, "api", "1h", '_msg:~"a|b"') == '_time:1h service:="api" (_msg:~"a|b")'
    assert logs.build_query(None, None, None) == "*"


def test_errors_groups_lines_that_differ_only_in_ids(server, keyring, capsys) -> None:
    server.body = jsonl(row("job 17 failed", 9), row("job 3 failed", 1), row("disk full", 5, level="fatal"))
    assert logs.main(["errors", "--url", server.url]) == 0
    assert capsys.readouterr().out.splitlines() == [
        "1x 01-02 03:04:05 myjobhunter/api FATAL disk full",
        "2x 01-02 03:04:09 myjobhunter/api ERROR job 17 failed",
    ]
    path, authorization, form = server.requests[0]
    assert (path, authorization) == ("/select/logsql/query", f"Bearer {TOKEN}")
    assert form["query"].startswith("_time:24h (level:in(")


def test_search_is_in_time_order_collapses_repeats_and_cuts_long_lines(server, keyring, capsys) -> None:
    server.body = jsonl(row("b" * 300, 3), row("same", 2), row("same", 1))
    assert logs.main(["search", "x", "--app", "myjobhunter", "--limit", "3", "--url", server.url]) == 0
    first, second, footer = capsys.readouterr().out.splitlines()
    assert first == "01-02 03:04:01 myjobhunter/api ERROR same  (x2)"
    assert second.endswith("b…(+60)")
    assert footer.startswith("-- newest 3 shown")
    assert server.requests[0][2] == {"query": '_time:24h app:="myjobhunter" (x)', "limit": "3", "timeout": "30s"}


def test_stats_rows_print_as_fields_and_control_characters_are_removed(server, keyring, capsys) -> None:
    server.body = jsonl({"app": "mbk", "n": "4"})
    logs.main(["search", "* | stats by (app) count() as n", "--url", server.url])
    server.body = jsonl(row("evil \x1b]0;title\x07 end", level=""))
    logs.main(["tail", "--url", server.url])
    out = capsys.readouterr().out
    assert "app=mbk n=4" in out and "\x1b" not in out and "\x07" not in out


def test_invisible_and_unassigned_characters_are_removed() -> None:
    # Format (bidi override, zero width, tag), private use, unassigned, surrogate.
    hidden = "\u202e\u200b\U000e0041\ue000\U000e0fff\ud800"
    assert logs.clip(f"a{hidden}b\u2028c d", 0) == "ab c d"


@pytest.mark.parametrize(("status", "expected"), [(404, "wrong or missing token"), (400, "HTTP 400: cannot parse query")])
def test_failures_say_what_to_do_without_the_token(server, keyring, capsys, status: int, expected: str) -> None:
    server.status, server.body = status, "cannot parse query"
    assert logs.main(["search", "x", "--url", server.url]) == 1
    captured = capsys.readouterr()
    assert expected in captured.err and TOKEN not in captured.out + captured.err


def test_a_redirect_is_not_followed_so_the_token_goes_nowhere_else(server, keyring, capsys) -> None:
    other = Server()
    try:
        server.status, server.headers = 302, {"Location": f"{other.url}/steal"}
        assert logs.main(["tail", "--url", server.url]) == 1
        assert other.requests == []
    finally:
        other.http.shutdown()


def test_the_token_is_not_sent_over_plain_http_to_another_host(keyring, capsys) -> None:
    assert logs.main(["tail", "--url", "http://logs.invalid"]) == 1
    assert "must be https" in capsys.readouterr().err


def test_no_saved_token_names_the_command_to_run(monkeypatch, capsys) -> None:
    monkeypatch.setattr(logs, "_keyring", lambda: FakeKeyring(None))
    assert logs.main(["errors"]) == 1
    assert "set-token" in capsys.readouterr().err


class _Tty(io.StringIO):
    def isatty(self) -> bool:
        return True


def test_set_token_reads_a_hidden_prompt_and_never_prints_it(monkeypatch, keyring, capsys) -> None:
    keyring.saved.clear()
    monkeypatch.setattr(sys, "stdin", _Tty())
    monkeypatch.setattr(logs.getpass, "getpass", lambda prompt: f"  {TOKEN}\n")
    assert logs.main(["set-token"]) == 0
    assert keyring.get_password(logs.KEYRING_SERVICE, logs.KEYRING_USER) == TOKEN
    captured = capsys.readouterr()
    assert TOKEN not in captured.out + captured.err


def test_set_token_refuses_to_echo_without_a_terminal(monkeypatch, keyring, capsys) -> None:
    keyring.saved.clear()
    monkeypatch.setattr(sys, "stdin", io.StringIO(TOKEN))
    assert logs.main(["set-token"]) == 1 and keyring.saved == {}
    assert logs.main(["set-token", "--stdin"]) == 0 and keyring.saved


def test_set_token_rejects_a_bad_paste(monkeypatch, keyring, capsys) -> None:
    keyring.saved.clear()
    monkeypatch.setattr(sys, "stdin", io.StringIO("LOGS_QUERY_TOKEN=" + TOKEN))
    assert logs.main(["set-token", "--stdin"]) == 1 and keyring.saved == {}
    assert TOKEN not in capsys.readouterr().err


VLOGS = os.environ.get("LOG_SEARCH_VLOGS_URL")
needs_vlogs = pytest.mark.skipif(not VLOGS, reason="no VictoriaLogs (LOG_SEARCH_VLOGS_URL)")


@pytest.fixture(scope="module")
def seeded() -> str:
    """An app name with two error lines and one info line stored under it."""
    app = f"clitest{os.getpid()}x{int(time.time())}"
    now = datetime.now(timezone.utc).isoformat()
    lines = [("job 1 failed", "error"), ("job 2 failed", "error"), ('quiet "a|b" line', "info")]
    body = jsonl(
        *[{"timestamp": now, "message": m, "level": lv, "app": app, "service": "api"} for m, lv in lines]
    ).encode()
    url = f"{VLOGS}/insert/jsonline?_stream_fields=app,service&_msg_field=message&_time_field=timestamp"
    urllib.request.urlopen(urllib.request.Request(url, data=body), timeout=10).close()
    deadline = time.monotonic() + 30
    while len(logs.query_rows(VLOGS, logs.build_query(app, None, "1h"), 10, TOKEN)) < 3:
        assert time.monotonic() < deadline, "VictoriaLogs never returned the seeded lines"
        threading.Event().wait(0.2)
    return app


@needs_vlogs
@pytest.mark.parametrize(
    ("command", "expected"),
    [
        (["errors"], "2x "),
        (["search", '"a|b"'], "quiet"),
        (["search", "* | stats by (level) count() as n"], "level=error n=2"),
        (["search", "level:info or nothinglikethis"], "quiet"),
        (["tail"], "job 2 failed"),
    ],
)
def test_live_queries(keyring, capsys, seeded: str, command: list[str], expected: str) -> None:
    assert logs.main([*command, "--app", seeded, "--url", VLOGS]) == 0
    assert expected in capsys.readouterr().out


@needs_vlogs
def test_live_follow_stops_by_itself(keyring, capsys, seeded: str) -> None:
    started = time.monotonic()
    assert logs.main(["tail", "--app", seeded, "--follow", "2", "--url", VLOGS]) == 0
    assert time.monotonic() - started < 20

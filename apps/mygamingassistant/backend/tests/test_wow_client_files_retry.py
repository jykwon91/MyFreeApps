"""Generator downloads survive a timeout or a 429 by backing off, but not other HTTP errors."""
import io
import urllib.error
from pathlib import Path

import pytest

from scripts.wow_world_map import sources
from scripts.wow_world_map.walk import client_files


def _http_error(code: int) -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://wago.tools/x", code, "err", {}, None)  # type: ignore[arg-type]


def _fail_then_serve(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, failures: list[Exception]) -> list[int]:
    calls: list[int] = []

    def fake_urlopen(_req: object, timeout: int) -> io.BytesIO:
        calls.append(1)
        if failures:
            raise failures.pop(0)
        return io.BytesIO(b"ok")

    monkeypatch.setattr(sources, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(sources.time, "sleep", lambda _s: None)
    monkeypatch.setattr(sources.urllib.request, "urlopen", fake_urlopen)
    return calls


@pytest.mark.parametrize(
    "failure",
    [
        _http_error(429),
        TimeoutError("handshake timed out"),
        urllib.error.URLError("handshake timed out"),
        ConnectionResetError("reset"),
    ],
)
def test_transient_failures_are_retried(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, failure: Exception) -> None:
    calls = _fail_then_serve(monkeypatch, tmp_path, [failure, failure])
    assert client_files.client_file(1) == b"ok"
    assert len(calls) == 3


def test_every_download_is_retried_not_only_client_files(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    calls = _fail_then_serve(monkeypatch, tmp_path, [TimeoutError("slow")])
    assert sources.wago_file(2) == b"ok"
    assert len(calls) == 2


def test_gives_up_after_the_last_attempt(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    calls = _fail_then_serve(monkeypatch, tmp_path, [TimeoutError("down")] * sources.RETRIES)
    with pytest.raises(TimeoutError):
        client_files.client_file(1)
    assert len(calls) == sources.RETRIES


def test_other_http_errors_are_not_retried(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    calls = _fail_then_serve(monkeypatch, tmp_path, [_http_error(404)])
    with pytest.raises(urllib.error.HTTPError):
        client_files.client_file(1)
    assert len(calls) == 1

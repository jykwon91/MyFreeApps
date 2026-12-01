"""``is_bare_origin``: the exact form a browser writes in its ``Origin`` header."""
from __future__ import annotations

import pytest

from platform_shared.core.bare_origin import is_bare_origin


@pytest.mark.parametrize(
    "value",
    [
        "https://mybookkeeper.myfreeapps.org",
        "http://localhost:5173",
        "http://127.0.0.1:8092",
        "https://app.example.org:8443",
        "http://[::1]:5173",
    ],
)
def test_a_bare_origin_is_one(value: str) -> None:
    assert is_bare_origin(value)


@pytest.mark.parametrize(
    "value",
    [
        "https://app.example.org/",
        "https://app.example.org/app",
        "https://app.example.org?x=1",
        "https://app.example.org?",
        "https://app.example.org#top",
        "https://App.example.org",
        "HTTPS://app.example.org",
        "https://app.example.org:443",
        "http://app.example.org:80",
        "https://app.example.org:",
        "https://app.example.org:99999",
        "https://user@app.example.org",
        "app.example.org",
        "//app.example.org",
        "https://",
        "chrome-extension://abcdefghijklmnop",
        "null",
        " https://app.example.org",
        "",
    ],
)
def test_anything_else_is_not(value: str) -> None:
    assert not is_bare_origin(value)

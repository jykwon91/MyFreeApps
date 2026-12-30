"""Reading a route template for its secrets, redacting them, and rewriting a payload's strings."""
from __future__ import annotations

import pytest
from fastapi import FastAPI

from platform_shared.core.route_template import (
    is_secret_parameter_name,
    parameter_converters,
    parameter_names,
    secret_search_pattern,
    spellings,
)
from platform_shared.core.secret_path_registry import (
    redact_paths,
    register_secret_path_routes,
    secret_values,
    value_replacements,
)
from platform_shared.core.string_replacement import map_strings

_TOKEN = "Zk3mQ9vTn2LpX7wRb4HsYa8D"


@pytest.fixture(autouse=True)
def _registered_routes() -> None:
    app = FastAPI()
    for path in ["/calendar/{token}.ics", "/invites/{token}/info", "/files/{secret_path:path}", "/languages/{code}", "/orgs/{org_id}"]:
        app.add_api_route(path, lambda: None)
    register_secret_path_routes(app)
    yield
    register_secret_path_routes(FastAPI())


@pytest.mark.parametrize(
    "name",
    ["token", "invite_token", "API_KEY", "share_secret", "invite_code", "verification-code", "signature", "report_hash", "otp"],
)
def test_names_that_look_secret(name: str) -> None:
    assert is_secret_parameter_name(name)


@pytest.mark.parametrize(
    "name",
    ["org_id", "slug", "lease_id", "tax_year", "file_name", "barcode", "monkey", "keyword", "postcode",
     "country_code", "language_code", "footprint", "hashtag", "tokens"],
)
def test_names_that_do_not(name: str) -> None:
    assert not is_secret_parameter_name(name)


def test_parameter_names_and_converters() -> None:
    template = "/a/{org_id:uuid}/b/{rest:path}/{token}.ics"
    assert parameter_names(template) == ["org_id", "rest", "token"]
    assert parameter_converters(template) == {"org_id": "uuid", "rest": "path", "token": "str"}


def test_a_template_with_no_secret_parameter_has_no_pattern() -> None:
    assert secret_search_pattern("/orgs/{org_id}") is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        (f"GET /calendar/{_TOKEN}.ics HTTP/1.1", "GET /calendar/{token}.ics HTTP/1.1"),
        (f"http://host/api/invites/{_TOKEN}/info?x=1", "http://host/api/invites/{token}/info?x=1"),
        (f'"POST /invites/{_TOKEN}/info/" 307', '"POST /invites/{token}/info/" 307'),
        (f"/files/{_TOKEN}/a/b.pdf, next", "/files/{secret_path}, next"),
        (f"/orgs/{_TOKEN}", f"/orgs/{_TOKEN}"),
        ("/languages/en-us", "/languages/en-us"),
        ("/calendar/short.ics", "/calendar/short.ics"),
        ("/calendar/{token}.ics", "/calendar/{token}.ics"),
    ],
)
def test_redact_paths(text: str, expected: str) -> None:
    assert redact_paths(text) == expected


def test_secret_values_reads_each_value_from_a_url() -> None:
    assert secret_values(f"http://host/api/invites/{_TOKEN}/info") == {"token": _TOKEN}
    assert secret_values("http://host/orgs/abc") == {}


def test_free_text_replacement_leaves_out_a_value_too_short_for_it() -> None:
    assert value_replacements({"token": "abcdefghij"}) == {}
    assert value_replacements({"token": _TOKEN}) == {_TOKEN: "{token}"}


def test_spellings_are_longest_first_and_include_the_decoded_and_encoded_forms() -> None:
    assert spellings("a%20b%2Fc") == ["a%20b%2Fc", "a b/c"]
    assert spellings("a b") == ["a%20b", "a b"]


def test_map_strings_rewrites_nested_values_and_keys_and_keeps_other_values() -> None:
    payload = {f"k {_TOKEN}": f"x {_TOKEN} y", "b": [_TOKEN, 3, {"c": f"/{_TOKEN}/"}], "d": None}
    rewritten = map_strings(payload, lambda text: text.replace(_TOKEN, "{token}"))
    assert rewritten == {"k {token}": "x {token} y", "b": ["{token}", 3, {"c": "/{token}/"}], "d": None}

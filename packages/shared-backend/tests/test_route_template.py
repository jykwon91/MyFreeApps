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
    unsafe_secret_template_reason,
)
from platform_shared.core.secret_path_registry import (
    UnsafeSecretPathRouteError,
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
    for path in ["/calendar/{token}.ics", "/invites/{token}/info", "/files/{file_token}", "/languages/{code}", "/orgs/{org_id}"]:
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
        (f"/files/{_TOKEN}.pdf, next", "/files/{file_token}, next"),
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


@pytest.mark.parametrize(
    "template",
    [
        "/{token}",
        "/{key}/{secret}",
        "/{org_id}/{token}",
        "/{token:path}",
        "/files/{secret_path:path}",
        "/{token}/info",
        "/{org_id}-{token}",
        "/{org_id}.{token}",
        "/x{token}",
        "/v{api_key}",
        "/{org_id}/v{api_key}",
        "/{org_id}/x{token}.ics",
    ],
)
def test_a_template_that_would_match_unrelated_text_is_unsafe(template: str) -> None:
    assert unsafe_secret_template_reason(template) is not None


@pytest.mark.parametrize(
    "template",
    ["/calendar/{token}.ics", "/invites/{token}/info", "/{org_id}/invites/{token}", "/orgs/{org_id}", "/health", "/files/v{api_key}"],
)
def test_a_template_with_a_whole_literal_segment_before_its_secret_is_safe(template: str) -> None:
    assert unsafe_secret_template_reason(template) is None


@pytest.mark.parametrize("template", ["/{token}", "/{key}/{secret}", "/{token:path}", "/v{api_key}", "/{org_id}-{token}"])
def test_registering_an_unsafe_route_fails_the_boot_and_names_it(template: str) -> None:
    app = FastAPI()
    app.add_api_route("/calendar/{token}.ics", lambda: None)
    app.add_api_route(template, lambda: None)
    with pytest.raises(UnsafeSecretPathRouteError, match=template.replace("{", r"\{").replace("}", r"\}")):
        register_secret_path_routes(app)


def test_an_unsafe_registration_keeps_what_was_registered_before() -> None:
    app = FastAPI()
    app.add_api_route("/{token}", lambda: None)
    with pytest.raises(UnsafeSecretPathRouteError):
        register_secret_path_routes(app)
    assert redact_paths("/usr/local/lib/python3.12/site-packages") == "/usr/local/lib/python3.12/site-packages"
    assert redact_paths(f"/calendar/{_TOKEN}.ics") == "/calendar/{token}.ics"

"""Reading a route template against a request path, and replacing text in a payload."""
from __future__ import annotations

import pytest

from platform_shared.core.route_template import (
    is_secret_parameter_name,
    parameter_names,
    secret_path_values,
    spellings,
)
from platform_shared.core.string_replacement import replace_in_strings

_TOKEN = "Zk3mQ9vTn2LpX7wRb4HsYa8D"


@pytest.mark.parametrize("name", ["token", "invite_token", "API_KEY", "share_secret", "verification_code", "signature"])
def test_names_that_look_secret(name: str) -> None:
    assert is_secret_parameter_name(name)


@pytest.mark.parametrize("name", ["org_id", "slug", "lease_id", "tax_year", "file_name", "story_id"])
def test_names_that_do_not(name: str) -> None:
    assert not is_secret_parameter_name(name)


def test_parameter_names_include_those_with_a_converter() -> None:
    assert parameter_names("/a/{org_id:uuid}/b/{rest:path}/{token}.ics") == ["org_id", "rest", "token"]


@pytest.mark.parametrize(
    ("template", "path", "expected"),
    [
        ("/calendar/{token}.ics", f"/calendar/{_TOKEN}.ics", {"token": _TOKEN}),
        ("/invites/{token}/info", f"/invites/{_TOKEN}/info", {"token": _TOKEN}),
        ("/organizations/{org_id}/invites/{token}", f"/organizations/abc/invites/{_TOKEN}", {"token": _TOKEN}),
        ("/files/{secret_path:path}", f"/files/{_TOKEN}/a/b", {"secret_path": f"{_TOKEN}/a/b"}),
        ("/orgs/{org_id}", "/orgs/00000000-0000-0000-0000-000000000000", {}),
        ("/languages/{code}", "/languages/en-us", {}),
        ("/calendar/{token}.ics", f"/other/{_TOKEN}.ics", {}),
    ],
)
def test_secret_path_values(template: str, path: str, expected: dict[str, str]) -> None:
    assert secret_path_values(template, path) == expected


def test_a_template_with_regex_characters_is_read_literally() -> None:
    assert secret_path_values("/v1.0/{token}+x", f"/v1.0/{_TOKEN}+x") == {"token": _TOKEN}
    assert secret_path_values("/v1.0/{token}+x", f"/v1X0/{_TOKEN}+x") == {}


def test_spellings_are_longest_first_and_include_the_decoded_and_encoded_forms() -> None:
    assert spellings("a%20b%2Fc") == ["a%20b%2Fc", "a b/c"]
    assert spellings("a b") == ["a%20b", "a b"]


def test_replace_in_strings_edits_nested_dicts_and_lists_and_keeps_other_values() -> None:
    payload = {"a": f"x {_TOKEN} y", "b": [f"{_TOKEN}", 3, {"c": f"/{_TOKEN}/"}], "d": None}
    assert replace_in_strings(payload, {_TOKEN: "{token}"}) == {
        "a": "x {token} y",
        "b": ["{token}", 3, {"c": "/{token}/"}],
        "d": None,
    }

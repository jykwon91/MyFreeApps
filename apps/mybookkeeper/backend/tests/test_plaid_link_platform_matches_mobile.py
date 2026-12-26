"""The phone app's Plaid Link wiring and the backend agree.

An Android link token names the app's package for OAuth banks to return to,
so ``PLAID_ANDROID_PACKAGE_NAME`` must be the package the phone app is built
as. The api-client sends ``platform`` with the same three values the request
schema takes. And the phone app declares Plaid's SDK, which is a native
module, in its package.json and the root lockfile, so a development build
includes it.

On iOS an OAuth bank returns through a universal link: the redirect path the
server sends, the path the website's apple-app-site-association claims for the
app (Team ID + bundle id), the app's ``associatedDomains`` host, the host
Caddy serves the website on, and the path the app ignores in its native
intent must all be the same.
"""
from __future__ import annotations

import json
import re
import typing
from pathlib import Path

from app.core.plaid_constants import PLAID_ANDROID_PACKAGE_NAME, PLAID_IOS_OAUTH_REDIRECT_PATH
from app.core.plaid_link_platform import PlaidLinkPlatform

_APP = Path(__file__).parents[2]
_MOBILE = _APP / "mobile"
_LOCKFILE = _APP.parents[1] / "package-lock.json"
_API_CLIENT_PLATFORM = _APP / "api-client" / "src" / "types" / "plaid" / "plaid-link-platform.ts"
_SDK = "react-native-plaid-link-sdk"
_AASA = _APP / "frontend" / "public" / ".well-known" / "apple-app-site-association"
_HOST_CADDYFILE = _APP.parents[1] / "infra" / "Caddyfile"
_PHONE_CONSTANTS = _MOBILE / "src" / "constants"
_TEAM_ID = re.compile(r"[A-Z0-9]{10}")


def _ios() -> dict[str, typing.Any]:
    return json.loads((_MOBILE / "app.json").read_text(encoding="utf-8"))["expo"]["ios"]


def _web_host() -> str:
    source = (_PHONE_CONSTANTS / "api.ts").read_text(encoding="utf-8")
    match = re.search(r'WEB_BASE_URL = [^;]*?"https://([^"/]+)"', source)
    assert match, "WEB_BASE_URL's default wasn't found"
    return match.group(1)


def test_the_apps_universal_link_domain_is_the_website_caddy_serves() -> None:
    host = _web_host()
    assert _ios()["associatedDomains"] == [f"applinks:{host}"]
    site_addresses = re.findall(r"(?m)^([^\s#{][^{]*)\{", _HOST_CADDYFILE.read_text(encoding="utf-8"))
    assert any(host in [a.strip() for a in line.split(",")] for line in site_addresses), host


def test_the_website_names_the_app_for_only_the_ios_return_path() -> None:
    ios = _ios()
    team_id = ios.get("appleTeamId", "")
    # The Team ID is public (it is in every AASA) but must be the real one: see the app's CLAUDE.md.
    assert _TEAM_ID.fullmatch(team_id), f"ios.appleTeamId {team_id!r} isn't a 10-character Apple Team ID"
    aasa = json.loads(_AASA.read_text(encoding="utf-8"))
    [details] = aasa["applinks"]["details"]
    assert details["appIDs"] == [f"{team_id}.{ios['bundleIdentifier']}"]
    assert [component["/"] for component in details["components"]] == [PLAID_IOS_OAUTH_REDIRECT_PATH]
    assert set(aasa) == {"applinks"}


def test_the_phone_app_ignores_the_same_return_path() -> None:
    source = (_PHONE_CONSTANTS / "bankConnections.ts").read_text(encoding="utf-8")
    match = re.search(r'PLAID_IOS_OAUTH_RETURN_PATH = "([^"]+)"', source)
    assert match and match.group(1) == PLAID_IOS_OAUTH_REDIRECT_PATH
    assert PLAID_IOS_OAUTH_REDIRECT_PATH != "/plaid-oauth"
    # It matches the link by the host iOS ties the app to, which can't drift from app.json.
    host = re.search(r'PLAID_IOS_OAUTH_RETURN_HOST = "([^"]+)"', source)
    assert host and _ios()["associatedDomains"] == [f"applinks:{host.group(1)}"]


def test_the_android_package_is_the_phone_apps() -> None:
    app_json = json.loads((_MOBILE / "app.json").read_text(encoding="utf-8"))
    assert app_json["expo"]["android"]["package"] == PLAID_ANDROID_PACKAGE_NAME


def test_the_api_client_sends_the_platforms_the_schema_takes() -> None:
    source = _API_CLIENT_PLATFORM.read_text(encoding="utf-8")
    union = re.search(r"export type PlaidLinkPlatform = ([^;]+);", source)
    assert union, "PlaidLinkPlatform's union wasn't found"
    sent = set(re.findall(r'"([a-z]+)"', union.group(1)))
    assert sent == set(typing.get_args(PlaidLinkPlatform))


def test_the_phone_app_declares_plaids_sdk_and_it_is_locked() -> None:
    package = json.loads((_MOBILE / "package.json").read_text(encoding="utf-8"))
    version = package["dependencies"][_SDK]
    # Native: an exact version, so a development build and the JavaScript always match.
    assert re.fullmatch(r"\d+\.\d+\.\d+", version), version
    lock = json.loads(_LOCKFILE.read_text(encoding="utf-8"))
    assert lock["packages"][f"node_modules/{_SDK}"]["version"] == version

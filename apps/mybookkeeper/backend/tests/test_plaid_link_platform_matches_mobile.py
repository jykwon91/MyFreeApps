"""The phone app's Plaid Link wiring and the backend agree.

An Android link token names the app's package for OAuth banks to return to,
so ``PLAID_ANDROID_PACKAGE_NAME`` must be the package the phone app is built
as. The api-client sends ``platform`` with the same three values the request
schema takes. And the phone app declares Plaid's SDK, which is a native
module, in its package.json and the root lockfile, so a development build
includes it.
"""
from __future__ import annotations

import json
import re
import typing
from pathlib import Path

from app.core.plaid_constants import PLAID_ANDROID_PACKAGE_NAME
from app.core.plaid_link_platform import PlaidLinkPlatform

_APP = Path(__file__).parents[2]
_MOBILE = _APP / "mobile"
_LOCKFILE = _APP.parents[1] / "package-lock.json"
_API_CLIENT_PLATFORM = _APP / "api-client" / "src" / "types" / "plaid" / "plaid-link-platform.ts"
_SDK = "react-native-plaid-link-sdk"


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

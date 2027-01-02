#!/usr/bin/env python3
"""Store-submission preflight: the things that cost a round trip with Apple, checked before the first submit.

    scripts/agent/store-preflight.py <app-slug> [--online] [--listing PATH] [--last-store-version X] [--root DIR]

Reads the repo (and, with --online, the public privacy and support URLs) and prints a PASS/FAIL/WARN table.
Exits 1 when any check FAILs, 0 otherwise. Nothing here reads or prints a secret. What a script can't see
(review notes, the screen recording, the reviewer's password, screenshots, age rating) is listed under
"Before the first App Store submission" in the root CLAUDE.md.

Standard library only, so it runs without an install.
"""
from __future__ import annotations

import argparse
import json
import re
import struct
import subprocess
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional, Union

PASS, FAIL, WARN = "PASS", "FAIL", "WARN"
REPO = Path(__file__).resolve().parents[2]
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
ICON_SIZE = 1024
# PNG colour types that carry an alpha channel (grey+alpha, RGBA); a tRNS chunk adds one to the others.
ALPHA_COLOR_TYPES = (4, 6)
SITE = "https://myfreeapps.org"
HTTP_TIMEOUT_SECONDS = 15
EAS = Path("infra") / "eas-cli" / "node_modules" / ".bin" / "eas"
EAS_TIMEOUT_SECONDS = 120
CLOSED_TRAIN = "Apple closes a version train once approved; use >= 1.0.0 and higher than the approved version"

# Plugins that make iOS ask for a permission, with the options that hold the text the user reads.
# The first option is required; the rest are checked when present. `false` (as in microphonePermission: false) turns a prompt off.
PERMISSION_PLUGINS: dict[str, tuple[str, ...]] = {
    "expo-location": ("locationWhenInUsePermission", "locationAlwaysAndWhenInUsePermission", "locationAlwaysPermission", "locationFullAccuracyPermission"),
    "expo-image-picker": ("photosPermission", "cameraPermission", "microphonePermission"),
    "expo-camera": ("cameraPermission", "microphonePermission", "recordAudioAndroid"),
    "expo-media-library": ("photosPermission", "savePhotosPermission"),
    "expo-contacts": ("contactsPermission",),
    "expo-calendar": ("calendarPermission", "remindersPermission"),
    "expo-local-authentication": ("faceIDPermission",),
    "expo-audio": ("microphonePermission",),
    "expo-av": ("microphonePermission",),
    "expo-speech-recognition": ("microphonePermission", "speechRecognitionPermission"),
    "expo-tracking-transparency": ("userTrackingPermission",),
}
# A permission string describes what the app does today: Apple rejects text about features that aren't in this build.
FUTURE_WORDS = re.compile(r"\b(soon|coming|future|upcoming|planned|eventually|will be able|in a later)\b", re.IGNORECASE)
PLACEHOLDER_ICON = re.compile(r"placeholder|todo|default[-_]icon", re.IGNORECASE)
VERSION = re.compile(r"^\d+\.\d+(\.\d+)?$")
NOT_SET = re.compile(r"^\s*(|todo.*|tbd|xxx+|0+)\s*$", re.IGNORECASE)


@dataclass(frozen=True)
class Result:
    status: str
    name: str
    detail: str


Check = Callable[["Context"], list[Result]]


class Context:
    def __init__(self, root: Path, slug: str, online: bool, listing: Optional[Path], last_store_version: Optional[str] = None) -> None:
        self.root, self.slug, self.online, self.listing = root, slug, online, listing
        self.last_store_version = last_store_version
        self.app = root / "apps" / slug
        self.mobile = self.app / "mobile"

    def json_file(self, path: Path) -> Union[dict, None]:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        return data if isinstance(data, dict) else None

    @property
    def expo(self) -> dict:
        return (self.json_file(self.mobile / "app.json") or {}).get("expo") or {}


def png_problems(path: Path) -> list[str]:
    """Why a file isn't a 1024x1024 PNG without alpha, or an empty list when it is."""
    try:
        data = path.read_bytes()
    except OSError:
        return ["cannot be read"]
    if not data.startswith(PNG_SIGNATURE) or data[12:16] != b"IHDR":
        return ["is not a PNG"]
    width, height, _depth, color_type = struct.unpack(">IIBB", data[16:26])
    problems = []
    if (width, height) != (ICON_SIZE, ICON_SIZE):
        problems.append(f"is {width}x{height}, not {ICON_SIZE}x{ICON_SIZE}")
    if color_type in ALPHA_COLOR_TYPES or _has_chunk(data, b"tRNS"):
        problems.append("has an alpha channel (App Store Connect rejects it)")
    return problems


def _has_chunk(data: bytes, kind: bytes) -> bool:
    offset = len(PNG_SIGNATURE)
    while offset + 8 <= len(data):
        length, name = struct.unpack(">I4s", data[offset:offset + 8])
        if name == kind:
            return True
        offset += 12 + length
    return False


def check_release_config(ctx: Context) -> list[Result]:
    text = _read(ctx.app / "app.yaml")
    if text is None:
        return [Result(FAIL, "app.yaml mobile_release", f"apps/{ctx.slug}/app.yaml not found")]
    on = re.search(r"^mobile_release:\s*true\s*$", text, re.MULTILINE) is not None
    return [Result(PASS if on else FAIL, "app.yaml mobile_release", "true" if on else "not `mobile_release: true`")]


def check_app_json(ctx: Context) -> list[Result]:
    if not ctx.expo:
        return [Result(FAIL, "app.json", f"apps/{ctx.slug}/mobile/app.json missing or has no `expo` object")]
    results = []
    bundle = (ctx.expo.get("ios") or {}).get("bundleIdentifier")
    results.append(Result(PASS if bundle else FAIL, "ios.bundleIdentifier", bundle or "not set"))
    results.extend(check_version(ctx))
    return results + check_icon(ctx)


def parse_version(text: object) -> Optional[tuple[int, ...]]:
    """1.10.0 as (1, 10, 0), padded to three parts so 1.10 == 1.10.0 and 1.10 > 1.9; None if it isn't a version."""
    if not isinstance(text, str) or not VERSION.match(text):
        return None
    parts = tuple(int(part) for part in text.split("."))
    return parts + (0,) * (3 - len(parts))


def app_exists_in_store_connect(ctx: Context) -> bool:
    """A release app whose eas.json already names its App Store Connect app has had (or will reuse) a version train."""
    release = re.search(r"^mobile_release:\s*true\s*$", _read(ctx.app / "app.yaml") or "", re.MULTILINE) is not None
    return release and _asc_app_id(ctx) is not None


def check_version(ctx: Context) -> list[Result]:
    text = ctx.expo.get("version")
    version = parse_version(text)
    if version is None:
        return [Result(FAIL, "version", f"{text!r} is not like 1.0.0")]
    results = []
    if version[0] == 0:
        if app_exists_in_store_connect(ctx):
            results.append(Result(FAIL, "version", f"{text}: {CLOSED_TRAIN}"))
        else:
            results.append(Result(WARN, "version", f"{text}: the first store version is normally 1.0.0"))
    else:
        results.append(Result(PASS, "version", str(text)))
    if ctx.last_store_version is not None:
        results.append(_newer_than(text, version, ctx.last_store_version, "--last-store-version"))
    if ctx.online:
        store, problem = store_build_version(ctx)
        if store is None:
            results.append(Result(WARN, "version vs last store build", f"not checked: {problem}"))
        else:
            results.append(_newer_than(text, version, store, "last finished store build"))
    return results


def _newer_than(text: object, version: tuple[int, ...], last: str, source: str) -> Result:
    name = f"version vs {source}"
    previous = parse_version(last)
    if previous is None:
        return Result(FAIL, name, f"{last!r} is not like 1.0.0")
    if version > previous:
        return Result(PASS, name, f"{text} is higher than {last}")
    return Result(FAIL, name, f"{text} is not higher than {last}: {CLOSED_TRAIN}")


def store_build_version(ctx: Context) -> tuple[Optional[str], str]:
    """The newest finished iOS store build's appVersion from the locked eas-cli, or (None, why not)."""
    eas = ctx.root / EAS
    if not eas.is_file():
        return None, "the locked eas-cli is not installed (run: npm ci --prefix infra/eas-cli --ignore-scripts)"
    command = [str(eas), "build:list", "--platform", "ios", "--status", "finished", "--limit", "1", "--json", "--non-interactive"]
    try:
        done = subprocess.run(command, cwd=ctx.mobile, capture_output=True, text=True, timeout=EAS_TIMEOUT_SECONDS)
        builds = json.loads(done.stdout)
        version = builds[0]["appVersion"]
    except (OSError, subprocess.SubprocessError, ValueError, IndexError, KeyError, TypeError):
        return None, "eas build:list did not return a finished build (not signed in to EAS, or none yet)"
    return (version, "") if isinstance(version, str) else (None, "the build has no appVersion")


def check_icon(ctx: Context) -> list[Result]:
    icon = ctx.expo.get("icon")
    if not isinstance(icon, str) or not icon:
        return [Result(FAIL, "icon", "expo.icon is not set")]
    path = ctx.mobile / icon
    if not path.is_file():
        return [Result(FAIL, "icon", f"{icon} does not exist")]
    problems = png_problems(path)
    if PLACEHOLDER_ICON.search(icon):
        problems.append("is named like a placeholder")
    return [Result(FAIL if problems else PASS, "icon", f"{icon} " + "; ".join(problems) if problems else f"{icon}: {ICON_SIZE}x{ICON_SIZE} PNG, no alpha")]


def check_eas_json(ctx: Context) -> list[Result]:
    eas = ctx.json_file(ctx.mobile / "eas.json")
    if eas is None:
        return [Result(FAIL, "eas.json", f"apps/{ctx.slug}/mobile/eas.json missing or unreadable")]
    has_profile = "production" in (eas.get("build") or {})
    asc = _raw_asc_app_id(eas)
    asc_ok = _asc_app_id(ctx) is not None
    return [
        Result(PASS if has_profile else FAIL, "eas.json build.production", "present" if has_profile else "no production profile"),
        Result(PASS if asc_ok else FAIL, "eas.json submit.production.ios.ascAppId", asc if asc_ok else f"{asc!r}: set the app's Apple ID (digits) after creating the app in App Store Connect"),
    ]


def _raw_asc_app_id(eas: dict) -> object:
    return ((((eas.get("submit") or {}).get("production") or {}).get("ios")) or {}).get("ascAppId")


def _asc_app_id(ctx: Context) -> Optional[str]:
    asc = _raw_asc_app_id(ctx.json_file(ctx.mobile / "eas.json") or {})
    return asc if isinstance(asc, str) and not NOT_SET.match(asc) and asc.isdigit() else None


def _plugin_entries(ctx: Context) -> list[tuple[str, Optional[dict]]]:
    entries = []
    for plugin in ctx.expo.get("plugins") or []:
        if isinstance(plugin, str):
            entries.append((plugin, None))
        elif isinstance(plugin, list) and plugin and isinstance(plugin[0], str):
            entries.append((plugin[0], plugin[1] if len(plugin) > 1 and isinstance(plugin[1], dict) else None))
    return entries


def _permission_strings(ctx: Context) -> dict[str, str]:
    """Every permission text the build will show, keyed by where it is set."""
    strings = {}
    for plugin, options in _plugin_entries(ctx):
        for key in PERMISSION_PLUGINS.get(plugin, ()):
            if options and isinstance(options.get(key), str):
                strings[f"{plugin}.{key}"] = options[key]
    for key, value in ((ctx.expo.get("ios") or {}).get("infoPlist") or {}).items():
        if key.startswith("NS") and key.endswith("UsageDescription") and isinstance(value, str):
            strings[f"ios.infoPlist.{key}"] = value
    return strings


def check_permissions(ctx: Context) -> list[Result]:
    results = []
    for plugin, options in _plugin_entries(ctx):
        keys = PERMISSION_PLUGINS.get(plugin)
        if keys is None:
            continue
        first = options.get(keys[0]) if options else None
        if options is not None and first is False:
            results.append(Result(PASS, f"permission text: {plugin}", f"{keys[0]} is off"))
        elif isinstance(first, str) and first.strip():
            results.append(Result(PASS, f"permission text: {plugin}", f"{keys[0]} set"))
        elif options is None:
            results.append(Result(WARN, f"permission text: {plugin}", "no options: the generic Expo text will be shown; say what the app uses it for"))
        else:
            results.append(Result(FAIL, f"permission text: {plugin}", f"{keys[0]} is missing"))
    for where, text in _permission_strings(ctx).items():
        future = FUTURE_WORDS.search(text)
        if future:
            results.append(Result(FAIL, f"permission text mentions a future feature: {where}", f"\"{future.group(0)}\" in: {text}"))
    if not results:
        results.append(Result(PASS, "permission text", "no permission plugins"))
    elif not any(r.status == FAIL and "future" in r.name for r in results):
        results.append(Result(PASS, "permission text: no future features", "none mention one"))
    return results


def check_account_screens(ctx: Context) -> list[Result]:
    text = _read(ctx.mobile / "screen-map.yaml")
    if text is None:
        return [Result(FAIL, "screen-map.yaml", f"apps/{ctx.slug}/mobile/screen-map.yaml not found")]
    screens = re.findall(r"^\s+screen:\s*(\S+)", text, re.MULTILINE)
    delete = [s for s in screens if re.search(r"delete", s, re.IGNORECASE)]
    present = [s for s in delete if _route_file(ctx, s)]
    results = [_result(bool(present), "in-app delete account", present[0] if present else "no screen-map entry for a delete screen with a file under mobile/app")]
    exports = [s for s in screens if re.search(r"export", s, re.IGNORECASE)]
    source = _mobile_source_mentions(ctx, "export my data")
    results.append(_result(bool(exports) or source, "in-app data export", exports[0] if exports else "\"Export my data\" found in mobile source" if source else "no export screen or \"Export my data\" action in mobile/app or mobile/src"))
    return results


def _route_file(ctx: Context, screen: str) -> bool:
    base = ctx.mobile / "app" / screen
    return any(base.with_suffix(ext).is_file() for ext in (".tsx", ".ts", ".jsx", ".js"))


def _mobile_source_mentions(ctx: Context, phrase: str) -> bool:
    for folder in ("app", "src"):
        for path in (ctx.mobile / folder).rglob("*.ts*") if (ctx.mobile / folder).is_dir() else ():
            if phrase in (_read(path) or "").lower():
                return True
    return False


def check_backend(ctx: Context) -> list[Result]:
    backend = ctx.app / "backend"
    cli = _read(backend / "app" / "cli" / "__init__.py") or ""
    wired = "add_review_commands" in cli and "platform_shared.cli.review_user_commands" in cli
    cap_markers = ("review_user_daily_cap", "user_daily_cap_service")
    sources = (backend / "app").rglob("*.py") if (backend / "app").is_dir() else ()
    cap = any(marker in (_read(path) or "") for path in sources for marker in cap_markers)
    return [
        _result(wired, "review-account CLI", "platform_shared review commands wired in app/cli" if wired else "app/cli does not register platform_shared add_review_commands"),
        _result(cap, "review-account daily cap", "review_user_daily_cap / user_daily_cap_service used" if cap else "no review_user_daily_cap or user_daily_cap_service in the backend"),
    ]


def check_site(ctx: Context) -> list[Result]:
    public = ctx.root / "sites" / "landing" / "public"
    results = []
    for page in ("privacy", "support"):
        path = public / ctx.slug / page / "index.html"
        results.append(_result(path.is_file(), f"{page} page file", f"sites/landing/public/{ctx.slug}/{page}/index.html" if path.is_file() else f"sites/landing/public/{ctx.slug}/{page}/index.html missing"))
    index = _read(public / "index.html") or ""
    results.append(_result(f"https://{ctx.slug}.myfreeapps.org/" in index, "landing card", "card links the app" if f"https://{ctx.slug}.myfreeapps.org/" in index else f"sites/landing/public/index.html has no card for {ctx.slug}.myfreeapps.org"))
    if ctx.online:
        for page in ("privacy", "support"):
            results.append(_online(f"{SITE}/{ctx.slug}/{page}/"))
    return results


def _online(url: str) -> Result:
    try:
        with urllib.request.urlopen(url, timeout=HTTP_TIMEOUT_SECONDS) as response:
            status = response.status
    except urllib.error.HTTPError as error:
        status = error.code
    except (urllib.error.URLError, OSError) as error:
        return Result(FAIL, f"online {url}", f"request failed: {error}")
    return _result(status == 200, f"online {url}", f"HTTP {status}")


def check_listing(ctx: Context) -> list[Result]:
    if ctx.listing is None:
        return [Result(WARN, "store listing draft", "not checked: pass --listing PATH to the draft (kept outside the repo)")]
    text = _read(ctx.listing)
    ok = text is not None and bool(text.strip())
    return [_result(ok, "store listing draft", str(ctx.listing) if ok else f"{ctx.listing} is missing or empty")]


def _result(ok: bool, name: str, detail: str) -> Result:
    return Result(PASS if ok else FAIL, name, detail)


def _read(path: Path) -> Optional[str]:
    try:
        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return None


CHECKS: tuple[Check, ...] = (check_release_config, check_app_json, check_eas_json, check_permissions, check_account_screens, check_backend, check_site, check_listing)


def run_checks(ctx: Context) -> list[Result]:
    if not ctx.app.is_dir():
        return [Result(FAIL, "app", f"apps/{ctx.slug} does not exist")]
    if not ctx.mobile.is_dir():
        return [Result(FAIL, "app", f"apps/{ctx.slug}/mobile does not exist")]
    return [result for check in CHECKS for result in check(ctx)]


def render(results: list[Result]) -> str:
    width = max(len(r.name) for r in results)
    lines = [f"{r.status:<4}  {r.name:<{width}}  {r.detail}" for r in results]
    counts = {status: sum(r.status == status for r in results) for status in (PASS, FAIL, WARN)}
    return "\n".join(lines) + f"\n\n{counts[PASS]} passed, {counts[FAIL]} failed, {counts[WARN]} warnings"


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Check an app's repo for what App Store review asks for.")
    parser.add_argument("slug")
    parser.add_argument("--online", action="store_true", help="also request the public privacy and support URLs")
    parser.add_argument("--listing", type=Path, help="the store listing draft (kept outside the repo)")
    parser.add_argument("--last-store-version", help="the version of the last build uploaded to App Store Connect; fails unless app.json's is higher")
    parser.add_argument("--root", type=Path, default=REPO, help="repo root (tests pass a fixture)")
    args = parser.parse_args(argv)
    results = run_checks(Context(args.root, args.slug, args.online, args.listing, args.last_store_version))
    print(render(results))
    print("\nNot checked here: see \"Before the first App Store submission\" in CLAUDE.md.")
    return 1 if any(r.status == FAIL for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())

"""scripts/agent/store-preflight.py against a fixture repo that passes, then broken one check at a time."""
import importlib.util
import json
import struct
import sys
import zlib
from collections.abc import Callable
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "agent" / "store-preflight.py"
spec = importlib.util.spec_from_file_location("store_preflight", SCRIPT)
assert spec and spec.loader
preflight = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = preflight
spec.loader.exec_module(preflight)

SLUG = "demoapp"
Mutation = Callable[[Path], None]


def png(width: int = 1024, height: int = 1024, color_type: int = 2, trns: bool = False) -> bytes:
    def chunk(kind: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[color_type]
    row = b"\x00" + b"\x00" * (width * channels)
    body = chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, color_type, 0, 0, 0))
    if color_type == 3:
        body += chunk(b"PLTE", b"\x00\x00\x00")
    if trns:
        body += chunk(b"tRNS", b"\x00")
    return preflight.PNG_SIGNATURE + body + chunk(b"IDAT", zlib.compress(row * height)) + chunk(b"IEND", b"")


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_repo(root: Path) -> None:
    app = root / "apps" / SLUG
    write(app / "app.yaml", f"app_slug: {SLUG}\nmobile: true\nmobile_release: true\n")
    expo = {
        "version": "1.0.0",
        "icon": "./assets/icon.png",
        "ios": {"bundleIdentifier": f"org.example.{SLUG}"},
        "plugins": ["expo-router", ["expo-image-picker", {"photosPermission": "Pick a photo of your dish.", "microphonePermission": False}]],
    }
    write(app / "mobile" / "app.json", json.dumps({"expo": expo}))
    (app / "mobile" / "assets").mkdir()
    (app / "mobile" / "assets" / "icon.png").write_bytes(png())
    eas = {"build": {"production": {}}, "submit": {"production": {"ios": {"ascAppId": "6853408470"}}}}
    write(app / "mobile" / "eas.json", json.dumps(eas))
    write(app / "mobile" / "screen-map.yaml", "routes:\n  /security:\n    screen: (app)/delete-account\n  /data:\n    screen: (app)/export-data\n")
    write(app / "mobile" / "app" / "(app)" / "delete-account.tsx", "export default 1;\n")
    write(app / "backend" / "app" / "cli" / "__init__.py", "from platform_shared.cli.review_user_commands import add_review_commands\n")
    write(app / "backend" / "app" / "core" / "config.py", "review_user_daily_cap: int = 25\n")
    public = root / "sites" / "landing" / "public"
    write(public / SLUG / "privacy" / "index.html", "<p>privacy</p>")
    write(public / SLUG / "support" / "index.html", "<p>support</p>")
    write(public / "index.html", f'<a href="https://{SLUG}.myfreeapps.org/">{SLUG}</a>')


def app_json(root: Path) -> Path:
    return root / "apps" / SLUG / "mobile" / "app.json"


def edit_expo(change: Callable[[dict], None]) -> Mutation:
    def apply(root: Path) -> None:
        data = json.loads(app_json(root).read_text())
        change(data["expo"])
        app_json(root).write_text(json.dumps(data))

    return apply


def edit_eas(change: Callable[[dict], None]) -> Mutation:
    def apply(root: Path) -> None:
        path = root / "apps" / SLUG / "mobile" / "eas.json"
        data = json.loads(path.read_text())
        change(data)
        path.write_text(json.dumps(data))

    return apply


def remove(relative: str) -> Mutation:
    return lambda root: (root / relative).unlink()


def replace(relative: str, text: str) -> Mutation:
    return lambda root: write(root / relative, text)


def run(root: Path, *, online: bool = False, listing: Path | None = None) -> dict[str, "preflight.Result"]:
    results = preflight.run_checks(preflight.Context(root, SLUG, online, listing))
    return {r.name: r for r in results}


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    make_repo(tmp_path)
    return tmp_path


def test_a_complete_app_has_no_failures(repo: Path) -> None:
    assert [r.name for r in run(repo).values() if r.status == preflight.FAIL] == []


@pytest.mark.parametrize(
    ("name", "mutation"),
    [
        ("app.yaml mobile_release", replace(f"apps/{SLUG}/app.yaml", "mobile: true\n")),
        ("ios.bundleIdentifier", edit_expo(lambda e: e["ios"].pop("bundleIdentifier"))),
        ("version", edit_expo(lambda e: e.pop("version"))),
        ("version", edit_expo(lambda e: e.update(version="one"))),
        ("icon", edit_expo(lambda e: e.pop("icon"))),
        ("icon", remove(f"apps/{SLUG}/mobile/assets/icon.png")),
        ("icon", edit_expo(lambda e: e.update(icon="./assets/placeholder-icon.png"))),
        ("eas.json build.production", edit_eas(lambda d: d["build"].pop("production"))),
        ("eas.json submit.production.ios.ascAppId", edit_eas(lambda d: d["submit"]["production"]["ios"].update(ascAppId="TODO"))),
        ("eas.json submit.production.ios.ascAppId", edit_eas(lambda d: d.pop("submit"))),
        ("in-app delete account", remove(f"apps/{SLUG}/mobile/app/(app)/delete-account.tsx")),
        ("in-app data export", replace(f"apps/{SLUG}/mobile/screen-map.yaml", "routes:\n  /security:\n    screen: (app)/delete-account\n")),
        ("review-account CLI", replace(f"apps/{SLUG}/backend/app/cli/__init__.py", "import argparse\n")),
        ("review-account daily cap", replace(f"apps/{SLUG}/backend/app/core/config.py", "x = 1\n")),
        ("privacy page file", remove(f"sites/landing/public/{SLUG}/privacy/index.html")),
        ("support page file", remove(f"sites/landing/public/{SLUG}/support/index.html")),
        ("landing card", replace("sites/landing/public/index.html", "<p>no cards</p>")),
    ],
)
def test_each_check_fails_when_its_thing_is_missing(repo: Path, name: str, mutation: Mutation) -> None:
    mutation(repo)
    assert run(repo)[name].status == preflight.FAIL


def test_the_first_store_version_warns_below_one(repo: Path) -> None:
    edit_expo(lambda e: e.update(version="0.0.1"))(repo)
    assert run(repo)["version"].status == preflight.WARN


@pytest.mark.parametrize(
    ("width", "height", "color_type", "trns", "problem"),
    [(512, 512, 2, False, "512x512"), (1024, 1024, 6, False, "alpha"), (1024, 1024, 4, False, "alpha"), (1024, 1024, 3, True, "alpha")],
)
def test_the_icon_must_be_1024_square_without_alpha(repo: Path, width: int, height: int, color_type: int, trns: bool, problem: str) -> None:
    (repo / "apps" / SLUG / "mobile" / "assets" / "icon.png").write_bytes(png(width, height, color_type, trns))
    result = run(repo)["icon"]
    assert result.status == preflight.FAIL
    assert problem in result.detail


def test_a_file_that_is_not_a_png_is_refused_as_an_icon(repo: Path) -> None:
    (repo / "apps" / SLUG / "mobile" / "assets" / "icon.png").write_bytes(b"GIF89a")
    assert "not a PNG" in run(repo)["icon"].detail


def test_a_permission_plugin_must_say_what_it_is_for(repo: Path) -> None:
    edit_expo(lambda e: e.update(plugins=[["expo-image-picker", {"cameraPermission": "Camera."}]]))(repo)
    assert run(repo)["permission text: expo-image-picker"].status == preflight.FAIL


def test_a_permission_plugin_with_no_options_warns(repo: Path) -> None:
    edit_expo(lambda e: e.update(plugins=["expo-location"]))(repo)
    assert run(repo)["permission text: expo-location"].status == preflight.WARN


@pytest.mark.parametrize("text", ["Coming soon: scan receipts.", "We plan features for the future.", "Upcoming voice notes."])
def test_a_permission_text_about_a_future_feature_fails(repo: Path, text: str) -> None:
    edit_expo(lambda e: e.update(plugins=[["expo-camera", {"cameraPermission": text}]]))(repo)
    results = run(repo)
    assert [n for n, r in results.items() if r.status == preflight.FAIL and "future feature" in n] == ["permission text mentions a future feature: expo-camera.cameraPermission"]


def test_info_plist_usage_descriptions_are_read_too(repo: Path) -> None:
    edit_expo(lambda e: e["ios"].update(infoPlist={"NSMicrophoneUsageDescription": "Voice notes are coming soon."}))(repo)
    assert any(r.status == preflight.FAIL and "NSMicrophoneUsageDescription" in n for n, r in run(repo).items())


def test_export_is_found_in_source_when_the_screen_map_has_no_export_screen(repo: Path) -> None:
    replace(f"apps/{SLUG}/mobile/screen-map.yaml", "routes:\n  /security:\n    screen: (app)/delete-account\n")(repo)
    write(repo / "apps" / SLUG / "mobile" / "src" / "More.tsx", "<Row label='Export my data' />")
    assert run(repo)["in-app data export"].status == preflight.PASS


def test_the_listing_is_checked_only_when_given(repo: Path, tmp_path: Path) -> None:
    assert run(repo)["store listing draft"].status == preflight.WARN
    assert run(repo, listing=tmp_path / "missing.md")["store listing draft"].status == preflight.FAIL
    draft = tmp_path / "listing.md"
    draft.write_text("Name: Demo\n")
    assert run(repo, listing=draft)["store listing draft"].status == preflight.PASS


def test_an_unknown_app_fails(tmp_path: Path) -> None:
    assert [r.status for r in preflight.run_checks(preflight.Context(tmp_path, "nope", False, None))] == [preflight.FAIL]


@pytest.mark.parametrize(("status", "expected"), [(200, preflight.PASS), (404, preflight.FAIL)])
def test_online_checks_the_public_urls(repo: Path, monkeypatch: pytest.MonkeyPatch, status: int, expected: str) -> None:
    class Response:
        def __init__(self) -> None:
            self.status = status

        def __enter__(self) -> "Response":
            return self

        def __exit__(self, *exc: object) -> None:
            return None

    asked: list[str] = []
    monkeypatch.setattr(preflight.urllib.request, "urlopen", lambda url, timeout: asked.append(url) or Response())
    results = run(repo, online=True)
    assert asked == [f"https://myfreeapps.org/{SLUG}/privacy/", f"https://myfreeapps.org/{SLUG}/support/"]
    assert results[f"online {asked[0]}"].status == expected


def test_the_exit_code_is_nonzero_only_for_a_failure(repo: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert preflight.main([SLUG, "--root", str(repo)]) == 0
    assert "PASS" in capsys.readouterr().out
    remove(f"sites/landing/public/{SLUG}/privacy/index.html")(repo)
    assert preflight.main([SLUG, "--root", str(repo)]) == 1
    assert "FAIL" in capsys.readouterr().out

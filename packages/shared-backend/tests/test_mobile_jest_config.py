"""Every phone app's jest config keeps the shared test setup the scaffold ships.

A setup file the template lists but an app's jest.config.js doesn't is a quiet regression: the
app's tests run, and the problem the file fixes comes back. The reset of each test file's RTK
Query stores is the case that prompted this: without it the Jest workers are force-exited with
"A worker process has failed to exit gracefully", and the pending timers make suites flaky.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
import yaml
from platform_shared.infra.render import has_phone_sign_in

_REPO_ROOT = Path(__file__).resolve().parents[3]
_TEMPLATE = _REPO_ROOT / "infra" / "templates" / "scaffold-mobile" / "jest.config.js"
_APP_CONFIGS = sorted(_REPO_ROOT.glob("apps/*/mobile/jest.config.js"))
_SHARED_SETUP = re.compile(r"packages/shared-mobile/(?:jest|test-support)/[\w./-]+")
_COMMENT = re.compile(r"/\*.*?\*/|//[^\n]*", re.DOTALL)
# Mocks for the sign-in screens' native WebView (the captcha), which an app with no phone sign-in never loads.
_SIGN_IN_ONLY_SETUP = {"packages/shared-mobile/jest/webview.js"}


def _listed_setup_files(source: str) -> set[str]:
    """The shared setup files a jest config names outside its comments."""
    return set(_SHARED_SETUP.findall(_COMMENT.sub("", source)))


def _shared_setup_files(config: Path) -> set[str]:
    return _listed_setup_files(config.read_text(encoding="utf-8"))


def test_a_commented_out_entry_does_not_count_as_listed() -> None:
    source = """
    setupFilesAfterEnv: [
      // "<rootDir>/../../../packages/shared-mobile/test-support/commentedLine.ts",
      /* "<rootDir>/../../../packages/shared-mobile/test-support/commentedBlock.ts", */
      "<rootDir>/../../../packages/shared-mobile/test-support/listed.ts",
    ],
    """
    assert _listed_setup_files(source) == {"packages/shared-mobile/test-support/listed.ts"}


def test_template_lists_the_shared_setup_files() -> None:
    listed = _shared_setup_files(_TEMPLATE)
    assert "packages/shared-mobile/test-support/resetStoresAfterAll.ts" in listed, (
        f"{_TEMPLATE.relative_to(_REPO_ROOT)} must list resetStoresAfterAll.ts, or every new app "
        "starts with Jest workers that can't exit."
    )
    assert "packages/shared-mobile/test-support/flushTimersAfterEach.ts" in listed
    assert "packages/shared-mobile/jest/keyboardController.js" in listed, (
        f"{_TEMPLATE.relative_to(_REPO_ROOT)} must list keyboardController.js: react-native-keyboard-controller "
        "has native views that don't exist under Jest, so any screen with a form fails to render without its mock."
    )
    assert "packages/shared-mobile/test-support/resetMockKeyboardBeforeEach.ts" in listed, (
        f"{_TEMPLATE.relative_to(_REPO_ROOT)} must list resetMockKeyboardBeforeEach.ts: the mock keyboard lasts a "
        "whole test file, so a test that opens it would leave the next one starting with the keyboard open."
    )
    assert "packages/shared-mobile/jest/reanimated.js" in listed, (
        f"{_TEMPLATE.relative_to(_REPO_ROOT)} must list reanimated.js: Reanimated needs native modules that don't "
        "exist under Jest, so a pinned bar, which animates with the keyboard, fails to render without its mock."
    )


@pytest.mark.parametrize("config", [_TEMPLATE, *_APP_CONFIGS], ids=lambda path: path.parents[1].name)
def test_config_resolves_reanimated_for_jest(config: Path) -> None:
    """Reanimated's Jest mock loads its web implementation, which only its resolver points Jest at."""
    source = _COMMENT.sub("", config.read_text(encoding="utf-8"))
    assert re.search(r'resolver:\s*"<rootDir>/\.\./\.\./\.\./packages/shared-mobile/jest/resolver\.js"', source), (
        f"{config.relative_to(_REPO_ROOT)} must set resolver to packages/shared-mobile/jest/resolver.js, or "
        "every test that renders a pinned bar fails to load Reanimated."
    )


def test_there_are_phone_apps_to_check() -> None:
    assert _APP_CONFIGS, "No apps/*/mobile/jest.config.js found, so the check below would pass on nothing."


@pytest.mark.parametrize("config", _APP_CONFIGS, ids=lambda path: path.parents[1].name)
def test_app_lists_every_shared_setup_file_the_template_does(config: Path) -> None:
    app_yaml = config.parents[1] / "app.yaml"
    signs_in = has_phone_sign_in(yaml.safe_load(app_yaml.read_text(encoding="utf-8")))
    expected = _shared_setup_files(_TEMPLATE) - (set() if signs_in else _SIGN_IN_ONLY_SETUP)
    missing = expected - _shared_setup_files(config)
    assert not missing, (
        f"{config.relative_to(_REPO_ROOT)} is missing shared jest setup that "
        f"infra/templates/scaffold-mobile/jest.config.js lists: {sorted(missing)}. "
        "Add them to its setupFiles / setupFilesAfterEnv."
    )


def test_shared_mobile_resets_its_own_stores() -> None:
    # No flushTimersAfterEach here: it keeps the one store an app's screens share across a file's tests
    # hearing updates, and shared-mobile's tests each build their own store.
    config = (_REPO_ROOT / "packages" / "shared-mobile" / "jest.config.js").read_text(encoding="utf-8")
    assert "test-support/resetStoresAfterAll.ts" in config


def test_shared_mobile_mocks_the_keyboard_controller() -> None:
    config = _COMMENT.sub("", (_REPO_ROOT / "packages" / "shared-mobile" / "jest.config.js").read_text(encoding="utf-8"))
    assert "jest/keyboardController.js" in config
    assert "test-support/resetMockKeyboardBeforeEach.ts" in config


def test_shared_mobile_mocks_reanimated() -> None:
    config = _COMMENT.sub("", (_REPO_ROOT / "packages" / "shared-mobile" / "jest.config.js").read_text(encoding="utf-8"))
    assert "jest/reanimated.js" in config
    assert re.search(r'resolver:\s*"<rootDir>/jest/resolver\.js"', config)

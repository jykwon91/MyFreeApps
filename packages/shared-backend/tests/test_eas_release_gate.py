"""The phone release gates (.github/scripts/eas_release_gate.py).

An over-the-air update must only reach binaries built from the same native code. These tests pin
that the OTA gate refuses (exit 1, nothing to publish) whenever a store build's runtime fingerprint
differs from the commit's, or no store build exists, and that a missing EXPO_TOKEN fails loudly.
The expo-updates and eas-cli calls are answered by a fake runner, so no network or EAS account is needed.
"""

from __future__ import annotations

import importlib.util
import json
import sys
from collections.abc import Sequence
from pathlib import Path
from types import ModuleType

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCRIPT = _REPO_ROOT / ".github" / "scripts" / "eas_release_gate.py"
_RELEASE = "Release Demo app"


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("eas_release_gate", _SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    # Dataclasses look their module up in sys.modules while the class is created.
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


_gate = _load()


class FakeEas:
    """Answers `expo-updates runtimeversion:resolve` and `eas build:list` like the real tools."""

    def __init__(
        self, local: dict[str, str], builds: dict[str, list[dict[str, object]]], fail: str = "", stdout: str | None = None
    ) -> None:
        self.local = local
        self.builds = builds
        self.fail = fail
        self.stdout = stdout
        self.calls: list[list[str]] = []

    def __call__(self, command: Sequence[str], cwd: Path) -> object:
        command = list(command)
        self.calls.append(command)
        platform = command[command.index("--platform") + 1]
        if self.fail and self.fail in command:
            return _gate.Completed(1, "", "boom: HTTP 401 Unauthorized")
        if self.stdout is not None:
            return _gate.Completed(0, self.stdout, "")
        if "runtimeversion:resolve" in command:
            return _gate.Completed(0, json.dumps({"runtimeVersion": self.local[platform]}), "")
        assert "build:list" in command
        for flag, value in (("--channel", "production"), ("--distribution", "store"), ("--status", "finished")):
            assert command[command.index(flag) + 1] == value
        return _gate.Completed(0, json.dumps(self.builds.get(platform, [])), "")


def _env(tmp_path: Path, token: str = "secret") -> dict[str, str]:
    return {
        "EXPO_TOKEN": token,
        "EAS_BIN": "/locked/eas",
        "TOKEN_ENVIRONMENT": "mobile-update",
        "RELEASE_WORKFLOW": _RELEASE,
        "GITHUB_OUTPUT": str(tmp_path / "output"),
        "GITHUB_STEP_SUMMARY": str(tmp_path / "summary"),
    }


def _output(tmp_path: Path) -> str:
    path = tmp_path / "output"
    return path.read_text("utf-8") if path.exists() else ""


class TestDecideOta:
    def test_both_platforms_match_publishes_to_all(self) -> None:
        decision = _gate.decide_ota({"ios": "a", "android": "b"}, {"ios": "a", "android": "b"}, _RELEASE)
        assert decision.platform == "all"

    def test_only_the_platform_with_a_build_is_published(self) -> None:
        decision = _gate.decide_ota({"ios": "a", "android": "b"}, {"ios": "a"}, _RELEASE)
        assert decision.platform == "ios"
        assert decision.runtimes == {"ios": "a"}

    @pytest.mark.parametrize(
        "built",
        [{"ios": "old"}, {"ios": "a", "android": "old"}, {"ios": "old", "android": "b"}, {"ios": ""}],
    )
    def test_any_differing_fingerprint_refuses_and_names_the_release_workflow(self, built: dict[str, str]) -> None:
        with pytest.raises(_gate.GateError, match="A new binary is required") as refused:
            _gate.decide_ota({"ios": "a", "android": "b"}, built, _RELEASE)
        assert f"run the '{_RELEASE}' workflow" in str(refused.value)

    def test_no_store_build_refuses(self) -> None:
        with pytest.raises(_gate.GateError, match="No finished store build"):
            _gate.decide_ota({"ios": "a", "android": "b"}, {}, _RELEASE)


class TestOtaCommand:
    def test_matching_fingerprints_write_the_platform(self, tmp_path: Path) -> None:
        fake = FakeEas({"ios": "f1", "android": "f2"}, {"ios": [{"runtime": {"version": "f1"}}]})
        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path), fake) == 0
        assert _output(tmp_path) == 'platform=ios\nruntimes={"ios":"f1"}\n'
        assert all(call[0] == "/locked/eas" for call in fake.calls if "build:list" in call)
        # expo-updates comes from the installed project; `npx --no` never downloads a package.
        assert all(call[:2] == ["npx", "--no"] for call in fake.calls if "runtimeversion:resolve" in call)

    @pytest.mark.parametrize("stdout", ["Logged in as robot\n", "", "[1, 2"])
    def test_a_successful_exit_that_prints_no_json_refuses(self, tmp_path: Path, stdout: str) -> None:
        fake = FakeEas({"ios": "f1", "android": "f2"}, {}, stdout=stdout)
        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path), fake) == 1
        assert _output(tmp_path) == ""

    def test_build_list_printing_an_object_refuses(self, tmp_path: Path) -> None:
        fake = FakeEas({"ios": "f1", "android": "f2"}, {})
        original = fake.__call__

        def answer(command: Sequence[str], cwd: Path) -> object:
            if "build:list" in command:
                return _gate.Completed(0, "{}", "")
            return original(command, cwd)

        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path), answer) == 1

    def test_a_native_change_refuses_and_writes_no_platform(self, tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
        fake = FakeEas({"ios": "new", "android": "f2"}, {"ios": [{"runtime": {"version": "old"}}]})
        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path), fake) == 1
        assert _output(tmp_path) == ""
        assert "::error::" in capsys.readouterr().out
        assert "A new binary is required" in (tmp_path / "summary").read_text("utf-8")

    def test_a_build_without_a_runtime_version_refuses(self, tmp_path: Path) -> None:
        fake = FakeEas({"ios": "f1", "android": "f2"}, {"ios": [{"id": "b0", "runtime": None}]})
        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path), fake) == 1
        assert _output(tmp_path) == ""

    def test_a_failing_build_list_refuses(self, tmp_path: Path) -> None:
        fake = FakeEas({"ios": "f1", "android": "f2"}, {}, fail="build:list")
        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path), fake) == 1
        assert _output(tmp_path) == ""

    def test_a_missing_token_refuses_before_any_call(self, tmp_path: Path) -> None:
        fake = FakeEas({"ios": "f1", "android": "f2"}, {"ios": [{"runtime": {"version": "f1"}}]})
        assert _gate.main(["gate", "ota", str(tmp_path)], _env(tmp_path, token=""), fake) == 1
        assert fake.calls == []
        assert "EXPO_TOKEN" in (tmp_path / "summary").read_text("utf-8")


class TestPublished:
    @staticmethod
    def _run(tmp_path: Path, updates: object, expected: str = '{"ios":"f1"}') -> int:
        path = tmp_path / "update.json"
        path.write_text(updates if isinstance(updates, str) else json.dumps(updates), "utf-8")
        return _gate.main(["gate", "published", str(path)], {**_env(tmp_path), "EXPECTED_RUNTIMES": expected})

    def test_matching_runtime_versions_pass(self, tmp_path: Path) -> None:
        updates = [{"platform": "ios", "runtimeVersion": "f1", "group": "g"}]
        assert self._run(tmp_path, updates) == 0

    def test_both_platforms_pass(self, tmp_path: Path) -> None:
        updates = [{"platform": "ios", "runtimeVersion": "f1"}, {"platform": "android", "runtimeVersion": "f2"}]
        assert self._run(tmp_path, updates, '{"android":"f2","ios":"f1"}') == 0

    @pytest.mark.parametrize(
        "updates",
        [
            [{"platform": "ios", "runtimeVersion": "other"}],
            [{"platform": "ios", "runtimeVersion": "f1"}, {"platform": "android", "runtimeVersion": "f2"}],
            [],
            {"platform": "ios", "runtimeVersion": "f1"},
            "Published!",
        ],
    )
    def test_anything_else_fails(self, tmp_path: Path, updates: object) -> None:
        assert self._run(tmp_path, updates) == 1

    def test_missing_expected_runtimes_fails(self, tmp_path: Path) -> None:
        assert self._run(tmp_path, [{"platform": "ios", "runtimeVersion": "f1"}], expected="") == 1


class TestToken:
    @pytest.mark.parametrize("token", ["", "   "])
    def test_empty_fails(self, tmp_path: Path, token: str, capsys: pytest.CaptureFixture[str]) -> None:
        assert _gate.main(["gate", "token"], _env(tmp_path, token=token)) == 1
        out = capsys.readouterr().out
        assert "::error::The EXPO_TOKEN secret is not set" in out
        assert "GitHub environment 'mobile-update'" in out

    def test_set_passes(self, tmp_path: Path) -> None:
        assert _gate.main(["gate", "token"], _env(tmp_path)) == 0


def _project(tmp_path: Path, submit: dict[str, object]) -> Path:
    (tmp_path / "eas.json").write_text(json.dumps({"submit": submit}), "utf-8")
    (tmp_path / "app.json").write_text(json.dumps({"expo": {"owner": "acme", "slug": "demo"}}), "utf-8")
    return tmp_path


class TestReleasePreflight:
    @pytest.mark.parametrize(
        "submit",
        [{}, {"production": {}}, {"production": {"ios": {"ascAppId": ""}}}, {"production": {"ios": {"ascAppId": "abc"}}}],
    )
    def test_refuses_without_the_app_store_app_id(self, tmp_path: Path, submit: dict[str, object]) -> None:
        project = _project(tmp_path, submit)
        assert _gate.main(["gate", "release", str(project)], _env(tmp_path)) == 1

    def test_passes_with_it(self, tmp_path: Path) -> None:
        project = _project(tmp_path, {"production": {"ios": {"ascAppId": "1234567890"}}})
        assert _gate.main(["gate", "release", str(project)], _env(tmp_path)) == 0

    def test_refuses_without_a_token(self, tmp_path: Path) -> None:
        project = _project(tmp_path, {"production": {"ios": {"ascAppId": "1234567890"}}})
        assert _gate.main(["gate", "release", str(project)], _env(tmp_path, token="")) == 1


class TestSummary:
    def test_links_every_build(self, tmp_path: Path) -> None:
        project = _project(tmp_path, {})
        builds = tmp_path / "builds.json"
        builds.write_text(json.dumps([{"id": "b1", "platform": "IOS"}, {"id": "b2", "platform": "ANDROID"}]), "utf-8")
        assert _gate.main(["gate", "summary", str(project), str(builds)], _env(tmp_path)) == 0
        text = (tmp_path / "summary").read_text("utf-8")
        assert "IOS: https://expo.dev/accounts/acme/projects/demo/builds/b1" in text
        assert "ANDROID: https://expo.dev/accounts/acme/projects/demo/builds/b2" in text
        assert "TestFlight" in text

    def test_unreadable_output_still_summarizes_with_a_warning(self, tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
        project = _project(tmp_path, {})
        builds = tmp_path / "builds.json"
        builds.write_text("not json", "utf-8")
        assert _gate.main(["gate", "summary", str(project), str(builds)], _env(tmp_path)) == 0
        assert "::warning::" in capsys.readouterr().out


def test_wrong_arguments_print_usage() -> None:
    assert _gate.main(["gate", "ota"], {}) == 2

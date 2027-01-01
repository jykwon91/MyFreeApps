"""Conformance: phone-app manifests, dependency alignment, Dependabot coverage and mobile CI wiring."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import yaml
from platform_shared.infra import render as _render, screen_map as _screen_map

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _read


def _mobile_manifests() -> list[Path]:
    """Every package.json that resolves against react-native."""
    return [
        _REPO_ROOT / "packages" / "shared-mobile" / "package.json",
        _REPO_ROOT / "infra" / "templates" / "scaffold-mobile" / "package.json",
        *sorted(_REPO_ROOT.glob("apps/*/mobile/package.json")),
    ]


def _optional_mobile_peers() -> set[str]:
    """The peers of @platform/mobile its package.json marks optional."""
    meta = json.loads(_read("packages", "shared-mobile", "package.json")).get("peerDependenciesMeta", {})
    return {name for name, flags in meta.items() if flags.get("optional")}


def _mobile_react_native_versions() -> set[str]:
    versions: set[str] = set()
    for manifest in _mobile_manifests():
        data = json.loads(manifest.read_text(encoding="utf-8"))
        for section in ("dependencies", "devDependencies", "peerDependencies"):
            if "react-native" in data.get(section, {}):
                versions.add(data[section]["react-native"])
    return versions


class TestReactVersionAlignment:
    """Web and mobile share one hoisted React. Expo pins an exact version, so
    the root override owns it and every web range must ask for that version.
    """

    @pytest.mark.parametrize(
        "manifest",
        [("apps", app, "frontend", "package.json") for app in _ALL_APPS]
        + [
            ("infra", "templates", "scaffold", "frontend", "package.json"),
            ("packages", "shared-frontend", "package.json"),
        ],
        ids="/".join,
    )
    @pytest.mark.parametrize("package", ["react", "react-dom"])
    def test_range_matches_root_override(self, manifest: tuple[str, ...], package: str) -> None:
        pinned = json.loads(_read("package.json"))["overrides"][package]
        assert re.fullmatch(r"\d+\.\d+\.\d+", pinned), (
            f"root overrides.{package} must be an exact version, got {pinned!r}."
        )
        data = json.loads(_read(*manifest))
        declared = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
        assert declared[package] == f"^{pinned}", (
            f"{'/'.join(manifest)} declares {package} {declared[package]!r}; "
            f"root overrides pin {pinned}. Update the range to ^{pinned}."
        )

    @pytest.mark.parametrize(
        "manifest",
        [m for m in _mobile_manifests() if m.parent.name != "shared-mobile"],
        ids=lambda path: path.relative_to(_REPO_ROOT).as_posix(),
    )
    def test_mobile_manifest_declares_every_platform_mobile_peer(self, manifest: Path) -> None:
        """Expo autolinks native modules only from the app's own dependencies, so a peer
        of @platform/mobile that an app doesn't list is missing at launch even though
        the shared barrel imports it. Every app and the scaffold must list all of them,
        except the optional ones, which only a separate entry imports (see below)."""
        optional = _optional_mobile_peers()
        peers = {
            name: version
            for name, version in json.loads(_read("packages", "shared-mobile", "package.json"))["peerDependencies"].items()
            if name not in optional
        }
        data = json.loads(manifest.read_text(encoding="utf-8"))
        declared = data.get("dependencies", {})
        rel = manifest.relative_to(_REPO_ROOT).as_posix()

        missing = sorted(set(peers) - set(declared))
        assert not missing, (
            f"{rel} is missing @platform/mobile peerDependencies {missing}. "
            "Add them to dependencies at the versions packages/shared-mobile uses."
        )
        mismatched = {
            name: (declared[name], peers[name])
            for name in peers
            if name.startswith(("expo-", "react-native-")) and declared[name] != peers[name]
        }
        assert not mismatched, f"{rel} disagrees with @platform/mobile peer ranges: {mismatched}."

    @pytest.mark.parametrize(
        "manifest", _mobile_manifests(), ids=lambda path: path.relative_to(_REPO_ROOT).as_posix()
    )
    def test_mobile_manifest_pins_exact_versions(self, manifest: Path) -> None:
        """Expo pins react and react-native exactly, and a range would let npm pick
        something else. Every place a mobile manifest names them has to be exact."""
        root = json.loads(_read("package.json"))
        data = json.loads(manifest.read_text(encoding="utf-8"))
        sections = [data.get(key, {}) for key in ("dependencies", "devDependencies", "peerDependencies")]
        rel = manifest.relative_to(_REPO_ROOT).as_posix()

        declared_react = [section["react"] for section in sections if "react" in section]
        assert declared_react, f"{rel} must declare react."
        assert set(declared_react) == {root["overrides"]["react"]}, (
            f"{rel} declares react {declared_react}; it must be exactly "
            f"{root['overrides']['react']}, the root override."
        )

        native = [section["react-native"] for section in sections if "react-native" in section]
        assert native, f"{rel} must declare react-native."
        for version in native:
            assert re.fullmatch(r"\d+\.\d+\.\d+", version), (
                f"{rel} declares react-native {version!r}; it must be an exact version."
            )
        assert set(native) == _mobile_react_native_versions(), (
            f"Mobile manifests disagree on react-native: {sorted(_mobile_react_native_versions())}."
        )

        for section in sections:
            if "react-dom" in section:
                assert section["react-dom"] == root["overrides"]["react-dom"], (
                    f"{rel} declares react-dom {section['react-dom']!r}; it must be exactly "
                    f"{root['overrides']['react-dom']}, the root override."
                )


class TestOptionalMobilePeersStayOffTheBarrel:
    """An optional peer of @platform/mobile (react-native-webview, expo-sqlite) is a native module that
    breaks an app at launch when imported without it. So only a separate entry, such as
    @platform/mobile/captcha, may import it, never anything the main entry reaches; and an
    app that imports such an entry has to list the peer itself."""

    _SHARED = _REPO_ROOT / "packages" / "shared-mobile"
    _RELATIVE_IMPORT = re.compile(r"""\bfrom\s+["'](\.{1,2}/[^"']+)["']""")
    # Each separate entry: its file in the package, and the optional peer it's kept apart for.
    _ENTRIES = {
        "@platform/mobile/captcha": ("captcha.ts", "react-native-webview"),
        "@platform/mobile/documentPicker": ("documentPicker.ts", "expo-document-picker"),
        "@platform/mobile/outbox": ("outbox.ts", "expo-sqlite"),
    }

    def _resolve(self, importer: Path, spec: str) -> Path | None:
        base = (importer.parent / spec).resolve()
        for candidate in (base.with_name(base.name + ".ts"), base.with_name(base.name + ".tsx"), base / "index.ts"):
            if candidate.is_file():
                return candidate
        return None

    def _reached_from(self, entry: Path) -> set[Path]:
        reached: set[Path] = set()
        pending = [entry]
        while pending:
            path = pending.pop()
            if path in reached:
                continue
            reached.add(path)
            for spec in self._RELATIVE_IMPORT.findall(path.read_text(encoding="utf-8")):
                target = self._resolve(path, spec)
                if target is not None:
                    pending.append(target)
        return reached

    def test_every_optional_peer_has_its_own_entry(self) -> None:
        assert set(_optional_mobile_peers()) == {peer for _, peer in self._ENTRIES.values()}

    @pytest.mark.parametrize("peer", sorted(_optional_mobile_peers()))
    def test_main_entry_never_reaches_an_optional_peer(self, peer: str) -> None:
        reached = self._reached_from(self._SHARED / "src" / "index.ts")
        importing = re.compile(rf"""\bfrom\s+["']{re.escape(peer)}(?:/[^"']*)?["']""")
        offenders = sorted(
            path.relative_to(_REPO_ROOT).as_posix()
            for path in reached
            if importing.search(path.read_text(encoding="utf-8"))
        )
        assert not offenders, (
            f"packages/shared-mobile/src/index.ts reaches {peer}, an optional peer, through {offenders}. "
            f"Export those from a separate entry (like captcha.ts) instead, or every app needs {peer}."
        )

    @pytest.mark.parametrize("entry", sorted(_ENTRIES))
    def test_an_entry_reaches_the_optional_peers_it_declares(self, entry: str) -> None:
        """Proves the walk above follows imports: each entry must reach its peer."""
        file, peer = self._ENTRIES[entry]
        reached = self._reached_from(self._SHARED / file)
        assert any(peer in path.read_text(encoding="utf-8") for path in reached)

    @pytest.mark.parametrize(
        "manifest", _mobile_manifests(), ids=lambda path: path.relative_to(_REPO_ROOT).as_posix()
    )
    def test_app_using_a_separate_entry_lists_its_peers(self, manifest: Path) -> None:
        if manifest.parent.name == "shared-mobile":
            pytest.skip("The package itself lists them as peers.")
        root = manifest.parent
        sources = [
            path
            for folder in ("app", "src")
            if (root / folder).is_dir()
            for path in (root / folder).rglob("*.ts*")
        ]
        texts = [path.read_text(encoding="utf-8") for path in sources]
        needed = {peer for entry, (_, peer) in self._ENTRIES.items() if any(entry in text for text in texts)}
        peers = json.loads(_read("packages", "shared-mobile", "package.json"))["peerDependencies"]
        declared = json.loads(manifest.read_text(encoding="utf-8")).get("dependencies", {})
        missing = {name: peers[name] for name in sorted(needed) if declared.get(name) != peers[name]}
        assert not missing, (
            f"{manifest.relative_to(_REPO_ROOT).as_posix()} imports a @platform/mobile entry that needs "
            f"{missing}; add them to dependencies at those versions and rebuild the development build."
        )


class TestMobileManifestsGetDependabotUpdates:
    """Dependabot only updates directories it's told about, so an app's mobile code
    with no entry would never get a dependency update and nothing would say so."""

    _CONFIG = yaml.safe_load(_read(".github", "dependabot.yml"))

    @pytest.mark.parametrize(
        "manifest", _mobile_manifests(), ids=lambda path: path.relative_to(_REPO_ROOT).as_posix()
    )
    def test_manifest_has_an_entry_holding_the_expo_pins(self, manifest: Path) -> None:
        directory = "/" + manifest.parent.relative_to(_REPO_ROOT).as_posix()
        entries = [
            update
            for update in self._CONFIG["updates"]
            if update["package-ecosystem"] == "npm" and update["directory"] == directory
        ]
        assert entries, f".github/dependabot.yml has no npm entry for {directory}."
        ignored = {rule["dependency-name"] for rule in entries[0]["ignore"]}
        expo_pinned = (
            "expo", "expo-*", "jest-expo", "react", "react-native", "react-native-*",
            "@react-native-community/*",
        )
        for pinned in expo_pinned:
            assert pinned in ignored, (
                f".github/dependabot.yml must ignore {pinned} for {directory}: the Expo SDK "
                f"pins it, so a Dependabot bump to it alone would fail expo-doctor."
            )


class TestApiClientsGetDependabotUpdates:
    """Each app's api-client is its own npm workspace with its own dependencies, so
    without a Dependabot entry they would never get an update and nothing would say so."""

    _CONFIG = yaml.safe_load(_read(".github", "dependabot.yml"))

    @pytest.mark.parametrize(
        "client",
        sorted(path.parent for path in (_REPO_ROOT / "apps").glob("*/api-client/package.json")),
        ids=lambda path: path.parent.name,
    )
    def test_client_has_an_npm_entry(self, client: Path) -> None:
        directory = "/" + client.relative_to(_REPO_ROOT).as_posix()
        assert any(
            update["package-ecosystem"] == "npm" and update["directory"] == directory
            for update in self._CONFIG["updates"]
        ), f".github/dependabot.yml has no npm entry for {directory}."


class TestSharedHooksAreHookLinted:
    """@platform/core and each app's API client hold React hooks shared by web and phone,
    and only their own lint runs over them, so it has to apply React's hook rules."""

    @pytest.mark.parametrize(
        "package",
        [_REPO_ROOT / "packages" / "shared-core", *sorted((_REPO_ROOT / "apps").glob("*/api-client"))],
        ids=lambda path: path.relative_to(_REPO_ROOT).as_posix(),
    )
    def test_lint_applies_hook_rules(self, package: Path) -> None:
        config = (package / "eslint.config.mjs").read_text(encoding="utf-8")
        manifest = json.loads((package / "package.json").read_text(encoding="utf-8"))
        assert "eslint-plugin-react-hooks" in manifest.get("devDependencies", {}), (
            f"{package.relative_to(_REPO_ROOT)}/package.json needs eslint-plugin-react-hooks in devDependencies."
        )
        assert "...reactHooks.configs.recommended.rules" in config, (
            f"{package.relative_to(_REPO_ROOT)}/eslint.config.mjs must spread "
            "reactHooks.configs.recommended.rules, as packages/shared-core does."
        )


class TestReactTypesHeldWithReact:
    """Root overrides pin @types/react alongside react, so a Dependabot entry holding one
    has to hold the other, or it opens PRs the override makes meaningless."""

    @pytest.mark.parametrize(
        "entry",
        [
            update
            for update in yaml.safe_load(_read(".github", "dependabot.yml"))["updates"]
            if update["package-ecosystem"] == "npm"
            and any(rule["dependency-name"] == "react" for rule in update.get("ignore", []))
        ],
        ids=lambda update: update["directory"],
    )
    def test_entry_holds_both(self, entry: dict[str, object]) -> None:
        ignored = {rule["dependency-name"] for rule in entry["ignore"]}
        assert "@types/react" in ignored, f"{entry['directory']} must ignore @types/react."


class TestWebMobileScreenMap:
    """A web route with no decision about mobile fails here. This suite runs in
    `shared-backend-tests`, which is required and never path-filtered, so a change
    to a web app can't skip it. Apps without `mobile: true` are not checked."""

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_routes_are_readable_in_every_app(self, app: str) -> None:
        """Runs for apps without `mobile` too: those are the ones new_mobile reads next,
        and a frontend reading as zero routes would make the check below mean nothing."""
        assert _screen_map.web_routes(_REPO_ROOT, app), f"Found no web routes in {app}."

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_every_web_route_has_an_entry(self, app: str) -> None:
        errors = _screen_map.check_app(_REPO_ROOT, app)
        assert not errors, "\n".join(errors)

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_mobile_workflow_exists_only_for_mobile_apps(self, app: str) -> None:
        config = yaml.safe_load(_read("apps", app, "app.yaml"))
        workflow = _REPO_ROOT / ".github" / "workflows" / f"ci-mobile-{app}.yml"
        assert workflow.exists() == _render.is_mobile_app(config), (
            f"{workflow.name} must exist exactly when apps/{app}/app.yaml sets `mobile: true`. "
            f"Re-render with `python -m platform_shared.infra.render --app {app}`, and delete "
            f"the workflow if the flag was removed."
        )


class TestMobileTypecheckCoversAllCode:
    """tsc only checks the folders a mobile tsconfig includes. A folder of code left out
    is checked only through whatever imports it, so a file nothing imports yet can break
    the build the day something does."""

    @staticmethod
    def _code_folders(mobile: Path) -> set[str]:
        return {
            folder.name
            for folder in mobile.iterdir()
            if folder.is_dir()
            and folder.name not in {"node_modules", ".expo", "assets"}
            and any(folder.rglob("*.ts*"))
        }

    @pytest.mark.parametrize(
        "mobile",
        [
            _REPO_ROOT / "infra" / "templates" / "scaffold-mobile",
            *sorted(
                _REPO_ROOT / "apps" / app / "mobile"
                for app in _ALL_APPS
                if _render.is_mobile_app(yaml.safe_load(_read("apps", app, "app.yaml")))
            ),
        ],
        ids=lambda mobile: str(mobile.relative_to(_REPO_ROOT)),
    )
    def test_tsconfig_includes_every_code_folder(self, mobile: Path) -> None:
        included = set(json.loads((mobile / "tsconfig.json").read_text(encoding="utf-8"))["include"])
        missing = self._code_folders(mobile) - included
        assert not missing, (
            f"{mobile.relative_to(_REPO_ROOT)}/tsconfig.json leaves {sorted(missing)} out of "
            f"`include`, so tsc never checks a file there that nothing imports."
        )


class TestMobileChecksWorkflow:
    """The reusable workflow is the only thing running the mobile toolchain in CI, and
    dropping a step from it would turn every caller's check quietly weaker."""

    _STEPS = yaml.safe_load(_read(".github", "workflows", "_mobile-checks.yml"))["jobs"]["checks"]

    def test_runs_on_ubuntu(self) -> None:
        assert self._STEPS["runs-on"] == "ubuntu-latest"

    @pytest.mark.parametrize("script", ["typecheck", "lint", "test", "doctor", "export"])
    def test_runs_each_check(self, script: str) -> None:
        commands = [step.get("run", "").strip() for step in self._STEPS["steps"]]
        expected = "npm test" if script == "test" else f"npm run {script}"
        assert expected in commands, f"_mobile-checks.yml must run `{expected}` as its own step."

    def test_doctor_result_doesnt_depend_on_what_expo_published_today(self) -> None:
        doctor = next(s for s in self._STEPS["steps"] if s.get("run", "").strip() == "npm run doctor")
        assert doctor["env"]["EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK"] == "1"

    @pytest.mark.parametrize("script", ["typecheck", "lint", "test"])
    def test_every_project_has_the_script(self, script: str) -> None:
        for manifest in _mobile_manifests():
            assert script in json.loads(manifest.read_text(encoding="utf-8"))["scripts"], (
                f"{manifest.relative_to(_REPO_ROOT).as_posix()} has no `{script}` script."
            )


class TestWebStaysOffSharedMobile:
    """shared-mobile isn't in the web Docker build, and that's what keeps react-native
    out of it. A web package that imported it would pass `npm ci` and fail at build."""

    _WEB_PACKAGES = [
        *(("apps", app, "frontend") for app in _ALL_APPS),
        ("infra", "templates", "scaffold", "frontend"),
        ("packages", "shared-frontend"),
        ("packages", "shared-core"),
    ]
    _SOURCE_SUFFIXES = frozenset({".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", ".cjs", ".json"})
    _REFERENCE = re.compile(r"""["'`][^"'`\n]*(?:@platform/mobile|shared-mobile)""")

    @pytest.mark.parametrize("package", _WEB_PACKAGES, ids="/".join)
    def test_manifest_excludes_shared_mobile(self, package: tuple[str, ...]) -> None:
        data = json.loads(_read(*package, "package.json"))
        for section in ("dependencies", "devDependencies", "peerDependencies"):
            assert "@platform/mobile" not in data.get(section, {}), (
                f"{'/'.join(package)}/package.json must not depend on @platform/mobile. "
                f"Logic shared with mobile belongs in @platform/core."
            )

    @pytest.mark.parametrize("package", _WEB_PACKAGES, ids="/".join)
    def test_source_doesnt_import_shared_mobile(self, package: tuple[str, ...]) -> None:
        """Workspace hoisting would let an import resolve with no manifest entry, and the
        same goes for a config file's alias, so this reads the whole package."""
        root = _REPO_ROOT.joinpath(*package)
        offenders = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in root.rglob("*")
            if path.suffix in self._SOURCE_SUFFIXES
            and path.is_file()
            and not {"node_modules", "dist"} & set(path.relative_to(root).parts)
            and self._REFERENCE.search(path.read_text(encoding="utf-8"))
        ]
        assert not offenders, (
            f"These must not import @platform/mobile: {offenders}. Logic shared with mobile "
            f"belongs in @platform/core."
        )

"""Conformance: rules for phone-app source (own website, dialogs, picked documents, captcha, two-step errors)."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from tests.conformance_support import (
    _WIDGET_SHARE_COPIES,
    _PHONE_APPS,
    _PHONE_APP_MOBILE_DIRS,
    _PHONE_SIGN_IN_APPS,
    _REPO_ROOT,
    _has_phone_sign_in,
    _read,
)


# What a phone app that sends people to its own website was built from. Opening any other site is fine.
_OWN_WEBSITE_PIECES = re.compile(r"\b(?:ComingToApp\w*|COMING_TO_APP\w*|WebLink\w*|useOpenWebsite|[wW]ebPath)\b")
# The website's URL written straight into a call to one of the phone's browser openers. A grep: a URL
# built into a variable first, or behind a nested call's ")", isn't seen.
_OPENS_OWN_WEBSITE = re.compile(
    r"\b(?:openLink|openURL|openWebsite|openBrowserAsync|openAuthSessionAsync)\s*\([^)]*\b(?:WEB_BASE_URL|webBaseUrl)\b"
)
# A public Turnstile site key: Cloudflare's, `0x` and then at least 16 letters, digits, - or _.
_TURNSTILE_SITE_KEY = re.compile(r"0x[A-Za-z0-9_-]{16,}")
# The default of the phone's site key, as written in mobile/src/constants/api.ts.
_TURNSTILE_DEFAULT = re.compile(r'\bTURNSTILE_SITE_KEY\s*=\s*process\.env\.EXPO_PUBLIC_TURNSTILE_SITE_KEY\s*\?\?\s*"([^"]*)"')


def _phone_source_files() -> list[Path]:
    """Every phone app's code, the shared phone package's (its separate entries too), and the scaffold's:
    tests left out."""
    shared = _REPO_ROOT / "packages" / "shared-mobile"
    roots = [
        _REPO_ROOT.joinpath(*mobile, folder)
        for mobile in _PHONE_APP_MOBILE_DIRS
        for folder in ("app", "src")
    ] + [shared / "src"]
    nested = [
        path
        for root in roots
        if root.is_dir()
        for path in root.rglob("*.ts*")
        if "__tests__" not in path.parts and "node_modules" not in path.parts
    ]
    return sorted([*nested, *shared.glob("*.ts*")])


class TestPhoneAppsNeverOpenTheirOwnWebsite:
    """A phone app never has a screen, tab, menu row or link that just opens that app's own website.

    Every app builds the screen natively or leaves it out. ComingToAppScreen, WebLink, useOpenWebsite
    and the `webPath` on a tab or menu row were how an app handed a page to the website, so none may
    come back, and neither may handing the website's URL to the browser. The Turnstile WebView loading
    the website's origin for the captcha is not a hand-off. (Sign-in's props make TypeScript refuse a
    sign-in screen with no in-app path; that is checked by `tsc`, not here.)
    """

    _RULE = (
        "a phone app must never have a screen, tab, menu row or link that just opens that app's own "
        "website. Build the screen in the app, or leave the page out of the phone and say why in "
        "screen-map.yaml. Opening another site (an authenticator app, a donation page) is fine."
    )

    def test_the_scan_reaches_the_code_it_guards(self) -> None:
        scanned = {path.relative_to(_REPO_ROOT).parts[:2] for path in _phone_source_files()}
        assert {("packages", "shared-mobile"), ("infra", "templates")} <= scanned
        assert {("apps", app) for app in _PHONE_APPS} <= scanned
        # The package's separate entries sit beside its src folder.
        entries = {_REPO_ROOT / "packages" / "shared-mobile" / name for name in ("captcha.ts", "documentPicker.ts", "outbox.ts")}
        assert entries <= set(_phone_source_files())

    @pytest.mark.parametrize(
        "pattern, source",
        [
            (_OWN_WEBSITE_PIECES, "<ComingToAppScreen title={x} />"),
            (_OWN_WEBSITE_PIECES, "<WebLink label={x} />"),
            (_OWN_WEBSITE_PIECES, "const open = useOpenWebsite();"),
            (_OWN_WEBSITE_PIECES, "{ name: 'index', title: 'Home', webPath: '/' }"),
            (_OWN_WEBSITE_PIECES, "webPath?: WebPath;"),
            (_OWN_WEBSITE_PIECES, '<MenuRow webPath="/x" />'),
            (_OWN_WEBSITE_PIECES, "const { webPath } = row;"),
            (_OPENS_OWN_WEBSITE, "await WebBrowser.openBrowserAsync(`${WEB_BASE_URL}/settings`);"),
            (_OPENS_OWN_WEBSITE, "await openLink(`${WEB_BASE_URL}/documents`);"),
            (_OPENS_OWN_WEBSITE, "void Linking.openURL(buildUrl(webBaseUrl, path))"),
        ],
    )
    def test_the_scan_recognises_what_it_forbids(self, pattern: re.Pattern[str], source: str) -> None:
        assert pattern.search(source), source

    @pytest.mark.parametrize(
        "source",
        [
            "const webPaths = routes;",
            "openLink(provider.external_url);",
            "turnstile(TURNSTILE_SITE_KEY, WEB_BASE_URL);",
            "const link = buildApplyUrl(WEB_BASE_URL, slug);",
        ],
    )
    def test_the_scan_leaves_other_code_alone(self, source: str) -> None:
        assert not _OWN_WEBSITE_PIECES.search(source)
        assert not _OPENS_OWN_WEBSITE.search(source)

    def test_no_phone_code_hands_a_page_to_the_website(self) -> None:
        found: dict[str, list[str]] = {}
        for path in _phone_source_files():
            text = path.read_text(encoding="utf-8")
            hits = sorted({m.group(0) for pattern in (_OWN_WEBSITE_PIECES, _OPENS_OWN_WEBSITE) for m in pattern.finditer(text)})
            if hits:
                found[path.relative_to(_REPO_ROOT).as_posix()] = hits
        assert not found, f"{found}: {self._RULE}"


# A URL written as a Swift string: its scheme, then what follows up to the closing quote.
_SWIFT_URL = re.compile(r'"([A-Za-z][A-Za-z0-9+.-]*)://([^"\s]*)"')
_SWIFT_QUERY_KEY = re.compile(r"[?&]([A-Za-z0-9_]+)=")
_SWIFT_WEB_URL = re.compile(r"https?://|WEB_BASE_URL|webBaseUrl", re.IGNORECASE)
# A scheme built from a value, or written without its "//".
_SWIFT_INTERPOLATED_SCHEME = re.compile(r'\\\([^)]*\)\s*:/')
_SWIFT_SCHEME_WITHOUT_SLASHES = re.compile(r'"[A-Za-z][A-Za-z0-9+.-]*:(?!//)[^"\s]*"')
# Building a URL: only WidgetLink.swift may (of the widget target).
_SWIFT_URL_CONSTRUCTION = re.compile(r"\bURL\s*\(|\bURLComponents\b|\bURLQueryItem\b|appendingPathComponent|appending\s*\(path")
_SWIFT_COMPONENT_SCHEME = re.compile(r'\.scheme\s*=\s*"([^"]*)"')
_SWIFT_COMPONENT_HOST = re.compile(r'\.host\s*=\s*"([^"]*)"')
_SWIFT_QUERY_ITEM_NAME = re.compile(r'URLQueryItem\(\s*name:\s*"([^"]*)"')
_TS_CONSTANT_BLOCK = r"export const {name} = \{{(.*?)\}} as const;"
_LINK_BUILDER = "WidgetLink.swift"


def _swift_targets(mobile: Path) -> list[Path]:
    """The widget target's Swift: the only target that opens links. The share extension has its own rules
    (test_conformance_share_extension.py): it reads web links shared to it and never opens one. The drop box files
    the widget keeps a byte-identical copy of (they build file paths, not links) are held to that file's rules there."""
    widget = mobile / "targets" / "widget"
    share = mobile / "targets" / "share"
    if not widget.is_dir():
        return []
    shared = {path.name for path in share.glob("*.swift")} if share.is_dir() else set()
    overlap = sorted(path.name for path in widget.rglob("*.swift") if path.name in shared)
    # Only the named copies are skipped: a new file that happens to share a name with a Share file is still scanned.
    assert overlap == sorted(_WIDGET_SHARE_COPIES), f"widget and share Swift files with the same name: {overlap}; expected {sorted(_WIDGET_SHARE_COPIES)}."
    return sorted(path for path in widget.rglob("*.swift") if path.name not in _WIDGET_SHARE_COPIES)


def _link_vocabulary(mobile: Path, name: str) -> set[str]:
    """The values of one `as const` block in src/constants/widgetLinks.ts (the routes or params +native-intent allows)."""
    source = (mobile / "src" / "constants" / "widgetLinks.ts").read_text(encoding="utf-8")
    block = re.search(_TS_CONSTANT_BLOCK.format(name=name), source, re.DOTALL)
    assert block, f"widgetLinks.ts has no `{name}` block."
    return set(re.findall(r':\s*"([^"]+)"', block.group(1)))


def _swift_link_problems(source: str, scheme: str, routes: set[str], params: set[str], *, builds_urls: bool) -> list[str]:
    """What in one Swift file breaks the widget link rules. `builds_urls` is true only for WidgetLink.swift."""
    problems = [f"web URL: {m.group(0)}" for m in _SWIFT_WEB_URL.finditer(source)]
    problems += [f"interpolated scheme: {m.group(0)}" for m in _SWIFT_INTERPOLATED_SCHEME.finditer(source)]
    problems += [f"scheme without //: {m.group(0)}" for m in _SWIFT_SCHEME_WITHOUT_SLASHES.finditer(source)]
    if not builds_urls:
        problems += [f"URL built outside {_LINK_BUILDER}: {m.group(0)}" for m in _SWIFT_URL_CONSTRUCTION.finditer(source)]
    for match in _SWIFT_URL.finditer(source):
        if match.group(1) != scheme:
            problems.append(f"scheme {match.group(1)}://")
            continue
        rest = match.group(2)
        route = re.split(r"[/?#]", rest, maxsplit=1)[0]
        if route not in routes:
            problems.append(f"route {route!r}")
        problems.extend(f"query key {key!r}" for key in _SWIFT_QUERY_KEY.findall(rest) if key not in params)
    problems += [f"scheme {m.group(1)!r}" for m in _SWIFT_COMPONENT_SCHEME.finditer(source) if m.group(1) != scheme]
    problems += [f"route {m.group(1)!r}" for m in _SWIFT_COMPONENT_HOST.finditer(source) if m.group(1) not in routes]
    problems += [f"query key {m.group(1)!r}" for m in _SWIFT_QUERY_ITEM_NAME.finditer(source) if m.group(1) not in params]
    return problems


class TestWidgetsOnlyOpenTheAppsOwnLinks:
    """A widget or control never opens the website, and only opens the app's own scheme with the routes and keys
    app/+native-intent lets through (anything else would land on Capture anyway). No Swift is compiled in CI, so
    this reads the .swift files in targets/ against src/constants/widgetLinks.ts. WidgetLink.swift is the one file
    that builds URLs; every other file uses its constants."""

    _MOBILES = [mobile for mobile in (_REPO_ROOT.joinpath(*parts) for parts in _PHONE_APP_MOBILE_DIRS) if _swift_targets(mobile)]
    _ROUTES = {"capture", "lists"}
    _PARAMS = {"name", "search"}

    def _problems(self, source: str, *, builds_urls: bool = False) -> list[str]:
        return _swift_link_problems(source, "myquicklist", self._ROUTES, self._PARAMS, builds_urls=builds_urls)

    def test_there_is_widget_code_to_check(self) -> None:
        assert self._MOBILES, "No phone app has Swift under targets/, so the checks below would pass on nothing."

    @pytest.mark.parametrize(
        "source",
        [
            'URL(string: "https://myquicklist.myfreeapps.org/lists")!',
            'URL(string: "http://example.com")',
            'URL(string: "otherapp://capture")!',
            'URL(string: "myquicklist://delete-account")!',
            'URL(string: "myquicklist://lists?text=hello")!',
            'URL(string: "myquicklist://lists?list=abc")!',
            'URL(string: "myquicklist://capture?note=\\(draft)")!',
            'URL(string: "\\(scheme)://capture")!',
            'URL(string: "myquicklist:capture")!',
            "let base = WEB_BASE_URL",
            "var parts = URLComponents()",
            'let item = URLQueryItem(name: "name", value: x)',
            "let url = base.appendingPathComponent(x)",
        ],
    )
    def test_the_scan_recognises_what_it_forbids(self, source: str) -> None:
        assert self._problems(source), source

    @pytest.mark.parametrize(
        "source",
        [
            'components.scheme = "otherapp"',
            'components.host = "delete-account"',
            'URLQueryItem(name: "text", value: x)',
        ],
    )
    def test_the_scan_checks_what_the_builder_assembles(self, source: str) -> None:
        assert self._problems(source, builds_urls=True), source

    @pytest.mark.parametrize(
        "source, builds_urls",
        [
            ('URL(string: "myquicklist://capture")!', True),
            ('URL(string: "myquicklist://lists?search=1")!', True),
            ('components.scheme = "myquicklist"', True),
            ('components.host = "lists"', True),
            ('URLQueryItem(name: "name", value: encoded)', True),
            ("Link(destination: WidgetLink.capture)", False),
            ('Text("Jot it down…")', False),
        ],
    )
    def test_the_scan_leaves_the_widgets_links_alone(self, source: str, builds_urls: bool) -> None:
        assert not self._problems(source, builds_urls=builds_urls), source

    @pytest.mark.parametrize("mobile", _MOBILES, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_the_vocabulary_is_what_the_scan_assumes(self, mobile: Path) -> None:
        assert _link_vocabulary(mobile, "LINK_ROUTE") == self._ROUTES
        assert _link_vocabulary(mobile, "LINK_PARAM") == self._PARAMS

    @pytest.mark.parametrize("mobile", _MOBILES, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_no_swift_link_leaves_the_apps_own_routes_and_only_the_builder_builds_urls(self, mobile: Path) -> None:
        scheme = json.loads((mobile / "app.json").read_text(encoding="utf-8"))["expo"]["scheme"]
        assert (mobile / "targets" / "widget" / _LINK_BUILDER).is_file(), f"{_LINK_BUILDER} is the one place URLs are built."
        routes, params = _link_vocabulary(mobile, "LINK_ROUTE"), _link_vocabulary(mobile, "LINK_PARAM")
        found = {
            path.relative_to(_REPO_ROOT).as_posix(): problems
            for path in _swift_targets(mobile)
            if (
                problems := _swift_link_problems(
                    path.read_text(encoding="utf-8"), scheme, routes, params, builds_urls=path.name == _LINK_BUILDER
                )
            )
        }
        assert not found, f"{found}: a widget may only open {scheme}:// links the app routes allow, never the website."

    @pytest.mark.parametrize("mobile", _MOBILES, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_the_builder_spells_out_its_percent_encoding(self, mobile: Path) -> None:
        source = (mobile / "targets" / "widget" / _LINK_BUILDER).read_text(encoding="utf-8")
        assert "percentEncodedQueryItems" in source, "a list name goes into the URL already percent-encoded, explicitly."
        assert re.search(r'CharacterSet\(\s*charactersIn:\s*"[A-Za-z0-9._~-]+"\s*\)', source), (
            "encode with an explicit unreserved set, not .alphanumerics or .urlQueryAllowed (they leave & or # alone)."
        )
        assert "addingPercentEncoding(withAllowedCharacters: unreserved)" in source

    @pytest.mark.parametrize("mobile", _MOBILES, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_the_widgets_default_list_is_the_one_the_copy_names(self, mobile: Path) -> None:
        widget = mobile / "targets" / "widget"
        in_intent = re.findall(r'@Parameter\([^)]*default:\s*"([^"]*)"', (widget / "QuickLinksIntent.swift").read_text(encoding="utf-8"))
        in_copy = re.findall(r'static let defaultList\s*=\s*"([^"]*)"', (widget / "WidgetCopy.swift").read_text(encoding="utf-8"))
        assert in_intent and in_copy, "the default list is a literal in QuickLinksIntent.swift and WidgetCopy.swift."
        assert in_intent == in_copy, f"QuickLinksIntent default {in_intent} differs from WidgetCopy.defaultList {in_copy}."

    @pytest.mark.parametrize("mobile", _MOBILES, ids=lambda path: path.relative_to(_REPO_ROOT).as_posix())
    def test_the_app_routes_system_links_through_native_intent(self, mobile: Path) -> None:
        assert (mobile / "app" / "+native-intent.ts").is_file(), "widget links need app/+native-intent.ts to refuse every other path."


# The count kept back until a value nears its limit (the website's), or a call asking for that mode.
_NEAR_LIMIT_COUNT = re.compile(r"\bcharacterCounter\b|[\"']near-limit[\"']")


class TestPhoneCountsAreAlwaysVisible:
    """A text limit shows "used / max" from the first keystroke on the phone: only the website waits until 90%."""

    _RULE = "show the count from the start with `characterCount` (or the `\"always\"` mode of the counters helpers)"

    @pytest.mark.parametrize("source", ['import { characterCounter } from "x";', 'counter={characterCounter(v, 5)}', 'countersFor(v, l, "near-limit")'])
    def test_the_scan_recognises_what_it_forbids(self, source: str) -> None:
        assert _NEAR_LIMIT_COUNT.search(source)

    @pytest.mark.parametrize("source", ['counter={characterCount(v, 5)}', 'countersFor(v, l, "always")', "const characterCounters = {}"])
    def test_the_scan_leaves_other_code_alone(self, source: str) -> None:
        assert not _NEAR_LIMIT_COUNT.search(source)

    def test_no_phone_code_hides_a_count_until_the_limit_is_near(self) -> None:
        found = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in _phone_source_files()
            if _NEAR_LIMIT_COUNT.search(path.read_text(encoding="utf-8"))
        ]
        assert not found, f"{found}: {self._RULE}"


# The opening tag around a `maxLength=` prop: its name, and everything up to the `>` that closes it.
_OPENING_TAG_START = re.compile(r"<([A-Z][A-Za-z]*)\b")
_LIMITED_INPUTS = {"FormField", "SearchField", "TextInput"}
# A limit that is not a text limit, so shows no count. Keyed by the file, with the reason.
_UNCOUNTED_LIMITS = {
    "apps/mybookkeeper/mobile/src/features/transactions/TransactionEditForm.tsx": (
        "the tax year's four digits are a format, not a text limit: '4 / 4' would be noise on a number"
    ),
    "apps/mygamingassistant/mobile/src/features/wow/guild/crafting/GuildRecipeControls.tsx": (
        "the counter sits beside the hint under the search box (a CharacterCounter), not inside the field"
    ),
    "packages/shared-mobile/src/components/SearchField.tsx": (
        "the primitive: it hands `maxLength` to the box and draws the `counter` its caller passes"
    ),
}


def _opening_tag_end(source: str, start: int) -> int:
    """Where the JSX opening tag that starts at `start` ends: the first `>` outside braces and quotes, not an arrow's."""
    depth = 0
    quote = ""
    for index in range(start, len(source)):
        char = source[index]
        if quote:
            quote = "" if char == quote else quote
        elif depth == 0 and char in "\"'":
            quote = char
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
        elif char == ">" and depth == 0 and source[index - 1] != "=":
            return index + 1
    return len(source)


def _limited_inputs_without_a_count(source: str) -> list[str]:
    """The `FormField`, `SearchField` and `TextInput` tags that set `maxLength` but no `counter`."""
    found: list[str] = []
    for match in _OPENING_TAG_START.finditer(source):
        if match.group(1) not in _LIMITED_INPUTS:
            continue
        tag = source[match.start() : _opening_tag_end(source, match.start())]
        if re.search(r"\bmaxLength=", tag) and not re.search(r"\bcounter=", tag):
            found.append(" ".join(tag.split())[:80])
    return found


class TestPhoneLimitedFieldsShowTheirCount:
    """A phone field with a `maxLength` shows "used / max" from the start: the cap would otherwise stop typing with no word why."""

    _RULE = "pass `counter={characterCount(value, MAX)}` (from @platform/core/utils/characterCount) beside `maxLength`"

    @pytest.mark.parametrize(
        "source",
        [
            "<FormField label={l} maxLength={20} onChangeText={f} value={v} />",
            "<FormField\n  label={l}\n  maxLength={LIMIT}\n  onChangeText={(t) => set(t)}\n  value={v}\n/>",
            "<TextInput maxLength={LIMIT} placeholder=\"a > b\" value={v} />",
            "<SearchField maxLength={LIMIT} onChangeText={f} value={v} />",
            "<FormField counterLabel={x} maxLength={N} value={v} />",
        ],
    )
    def test_the_scan_catches_a_limit_with_no_count(self, source: str) -> None:
        assert len(_limited_inputs_without_a_count(source)) == 1

    @pytest.mark.parametrize(
        "source",
        [
            "<FormField counter={characterCount(v, 20)} maxLength={20} value={v} />",
            "<FormField\n  maxLength={LIMIT}\n  counter={cond ? characterCount(v, LIMIT) : undefined}\n  onChangeText={(t) => set(t)}\n/>",
            "<FormField label={l} value={v} />",
            "<UtilityPlanTextField maxLength={LIMIT} field=\"a\" />",
            "type Props = { maxLength?: number };",
        ],
    )
    def test_the_scan_leaves_other_code_alone(self, source: str) -> None:
        assert not _limited_inputs_without_a_count(source)

    def test_every_limit_shows_its_count(self) -> None:
        found = {
            relative: tags
            for path in _phone_source_files()
            if (relative := path.relative_to(_REPO_ROOT).as_posix()) not in _UNCOUNTED_LIMITS
            if (tags := _limited_inputs_without_a_count(path.read_text(encoding="utf-8")))
        }
        assert not found, f"{found}: {self._RULE}"

    @pytest.mark.parametrize("relative", sorted(_UNCOUNTED_LIMITS))
    def test_each_exemption_is_still_needed(self, relative: str) -> None:
        text = (_REPO_ROOT / relative).read_text(encoding="utf-8")
        assert _limited_inputs_without_a_count(text), f"{relative} now counts its limit: drop it from _UNCOUNTED_LIMITS"


# The native dialog reached by name, as a second guard behind the import rule below.
_NATIVE_DIALOG_CALL = re.compile(r"\bAlert\s*(?:\.\s*alert|\[\s*[\"']alert[\"']\s*\])\s*\(")
# `import { Alert, type AlertButton as B } from "react-native"`: what is inside the braces.
_REACT_NATIVE_NAMED_IMPORT = re.compile(r"import\s*\{([^}]*)\}\s*from\s*[\"']react-native[\"']")
# `Alert` taken as a value, under its own name or an alias: not `type Alert`, not `AlertButton`.
_ALERT_VALUE_SPECIFIER = re.compile(r"(?<![\w$])(?<!type\s)Alert(?![\w$])")
_REACT_NATIVE_NAMESPACE_ALERT = re.compile(r"\bRN\s*\.\s*Alert\b|require\(\s*[\"']react-native[\"']\s*\)\s*\.\s*Alert\b")
_DIALOG_HELPER = _REPO_ROOT / "packages" / "shared-mobile" / "src" / "utils" / "askChoice.ts"


def _opens_native_dialog(source: str) -> bool:
    """Whether the source takes React Native's `Alert` as a value (so can open a dialog under any name)."""
    for named in _REACT_NATIVE_NAMED_IMPORT.finditer(source):
        for specifier in named.group(1).split(","):
            if _ALERT_VALUE_SPECIFIER.match(specifier.strip()):
                return True
    return bool(_NATIVE_DIALOG_CALL.search(source) or _REACT_NATIVE_NAMESPACE_ALERT.search(source))


class TestPhoneDialogsGoThroughAskChoice:
    """A phone app asks every question through `askChoice` (@platform/mobile), never `Alert.alert`.

    Android dismisses a dialog with its Back key or a tap outside only when the dialog is
    `cancelable`, which `Alert.alert` is not by default: the key did nothing, so the dialog could not be
    left. `askChoice` makes every dialog cancelable and maps a dismissal to its first, safe button, so
    a dismissal can never confirm what the dialog asks (a delete, a discard, a sign-out).
    """

    _RULE = (
        "ask through askChoice(title, message, [cancelButton, ...]) from @platform/mobile: Android's Back "
        "key and a tap outside dismiss a dialog only when it is cancelable, and askChoice also makes "
        "that dismissal choose the cancel button, never a confirmation."
    )

    def test_the_scan_reaches_the_code_it_guards(self) -> None:
        scanned = set(_phone_source_files())
        assert _DIALOG_HELPER in scanned
        assert {("apps", app) for app in _PHONE_APPS} <= {path.relative_to(_REPO_ROOT).parts[:2] for path in scanned}

    @pytest.mark.parametrize(
        "source",
        [
            "Alert.alert('Delete?', 'Gone.', [{ text: 'Cancel', style: 'cancel' }]);",
            "    Alert.alert(\n      title,",
            "Alert . alert(title, body);",
            "import { Alert } from 'react-native';",
            "import { Text, Alert, View } from \"react-native\";",
            "import {\n  Alert as RNAlert,\n  Text,\n} from 'react-native';",
            "import { Alert as RNAlert } from 'react-native';\nRNAlert.alert(title);",
            "import { Alert } from 'react-native';\nconst { alert } = Alert;\nalert(title);",
            "import { Alert } from 'react-native';\nAlert['alert'](title, body);",
            "RN.Alert.alert(title);",
        ],
    )
    def test_the_scan_recognises_what_it_forbids(self, source: str) -> None:
        assert _opens_native_dialog(source), source

    @pytest.mark.parametrize(
        "source",
        [
            "askChoice('Delete?', 'Gone.', [{ text: 'Cancel', style: 'cancel' }]);",
            "import { Text, View } from 'react-native';",
            "import { type AlertButton, Text } from 'react-native';",
            "import { Alert as Unused } from 'not-react-native';",
            "import type { Alert } from 'react-native';\n",
            "import { type Alert, Text } from 'react-native';",
            "import { Text, type AlertOptions } from 'react-native';",
            "const alertCount = alerts.length;",
        ],
    )
    def test_the_scan_leaves_other_code_alone(self, source: str) -> None:
        assert not _opens_native_dialog(source), source

    def test_the_helper_is_the_only_place_that_opens_a_native_dialog(self) -> None:
        assert _opens_native_dialog(_DIALOG_HELPER.read_text(encoding="utf-8"))
        found = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in _phone_source_files()
            if path != _DIALOG_HELPER and _opens_native_dialog(path.read_text(encoding="utf-8"))
        ]
        assert not found, f"{found}: {self._RULE}"


_LIBRARY_DOCUMENT_PICK = re.compile(r"\bgetDocumentAsync\b")
_DOCUMENT_PICK = re.compile(r"\bopenDocumentPicker\s*\(")
_DOCUMENT_PICK_HELPER = _REPO_ROOT / "packages" / "shared-mobile" / "src" / "utils" / "openDocumentPicker.ts"
_PICKER_COPIES_AT_LAUNCH = re.compile(r"^\s+clearPickerCopies\(\);", re.MULTILINE)
_PICKER_COPIES_AT_SIGN_OUT = re.compile(r"onAccountLeft\(session,.*?\bclearPickerCopies\b", re.DOTALL)


def _apps_that_pick_documents() -> list[str]:
    return [
        app
        for app in _PHONE_APPS
        if any(
            _DOCUMENT_PICK.search(path.read_text(encoding="utf-8"))
            for path in _phone_source_files()
            if path.relative_to(_REPO_ROOT).parts[:2] == ("apps", app)
        )
    ]


class TestPhonePickedDocumentsAreNotLeftBehind:
    """A document picked on a phone is someone's paperwork, and picking it makes copies nothing else removes.

    iOS's picker copies each chosen file into tmp/<bundle id>-Inbox and expo-document-picker hands back a
    second copy in the cache. So every pick goes through openDocumentPicker (@platform/mobile/documentPicker),
    which keeps the second copy and removes the first, and every app that picks documents clears what's left
    with clearPickerCopies at launch and when the account leaves the phone.
    """

    def test_the_scan_finds_the_apps_that_pick_documents(self) -> None:
        assert {"mybookkeeper", "myjobhunter", "mygamingassistant"} <= set(_apps_that_pick_documents())

    @pytest.mark.parametrize(
        "source, is_bare",
        [
            ("await DocumentPicker.getDocumentAsync({ type });", True),
            ('import { getDocumentAsync } from "expo-document-picker";', True),
            ("await openDocumentPicker({ type });", False),
            ('import type { DocumentPickerAsset } from "expo-document-picker";', False),
        ],
    )
    def test_the_scan_recognises_a_pick_made_without_the_helper(self, source: str, is_bare: bool) -> None:
        assert bool(_LIBRARY_DOCUMENT_PICK.search(source)) is is_bare, source

    def test_only_the_shared_helper_calls_the_picker(self) -> None:
        bare = [
            path.relative_to(_REPO_ROOT).as_posix()
            for path in _phone_source_files()
            if path != _DOCUMENT_PICK_HELPER and _LIBRARY_DOCUMENT_PICK.search(path.read_text(encoding="utf-8"))
        ]
        assert not bare, f"{bare}: pick with openDocumentPicker, from @platform/mobile/documentPicker"

    def test_the_helper_takes_a_copy_and_removes_ios_own(self) -> None:
        helper = _DOCUMENT_PICK_HELPER.read_text(encoding="utf-8")
        assert "getDocumentAsync({ ...request, copyToCacheDirectory: true })" in helper
        assert re.search(r"finally\s*\{\s*clearPickerInbox\(\);", helper)

    @pytest.mark.parametrize("app", _apps_that_pick_documents())
    def test_app_clears_picked_copies_at_launch_and_sign_out(self, app: str) -> None:
        mobile = _REPO_ROOT / "apps" / app / "mobile"
        layout = (mobile / "app" / "_layout.tsx").read_text(encoding="utf-8")
        store = (mobile / "src" / "lib" / "store.ts").read_text(encoding="utf-8")
        assert _PICKER_COPIES_AT_LAUNCH.search(layout), f"{app}: call clearPickerCopies() at launch, in app/_layout.tsx"
        # An app with no sign-in has no account to leave the phone.
        if _has_phone_sign_in(app):
            assert _PICKER_COPIES_AT_SIGN_OUT.search(store), f"{app}: call clearPickerCopies in onAccountLeft, in src/lib/store.ts"


def _shows_captcha(mobile_root: Path) -> bool:
    """True when any screen or component under mobile/src or mobile/app imports the shared captcha."""
    return any(
        "@platform/mobile/captcha" in path.read_text(encoding="utf-8")
        for folder in ("src", "app")
        for path in (mobile_root / folder).rglob("*.ts*")
    )


class TestPhoneCaptchaAppHasItsTurnstileSiteKey:
    """Any phone app that shows the Turnstile captcha (sign-up and password reset, or a public form such as MGA's
    Suggest a feature) needs a real site key: an empty one sends no captcha token and the backend rejects the
    request with a 400 in production. The scaffold ships an empty default on purpose (a new app has no key yet);
    an app that shows the captcha must set its own."""

    # Sign-in apps always show it; any other phone app is found by importing the shared captcha.
    _CAPTCHA_APPS = [
        app for app in _PHONE_APPS if app in _PHONE_SIGN_IN_APPS or _shows_captcha(_REPO_ROOT / "apps" / app / "mobile")
    ]

    @pytest.mark.parametrize("folder", ["src", "app"])
    def test_a_captcha_under_either_folder_is_found(self, tmp_path: Path, folder: str) -> None:
        for name in ("src", "app"):
            (tmp_path / name).mkdir()
        (tmp_path / folder / "Form.tsx").write_text('import { Turnstile } from "@platform/mobile/captcha"; // café', encoding="utf-8")
        assert _shows_captcha(tmp_path)

    def test_no_captcha_import_is_not_found(self, tmp_path: Path) -> None:
        for name in ("src", "app"):
            (tmp_path / name).mkdir()
        (tmp_path / "app" / "Form.tsx").write_text("export const x = 1;", encoding="utf-8")
        assert not _shows_captcha(tmp_path)

    def test_an_app_with_the_captcha_only_under_app_and_an_empty_key_fails(self, tmp_path: Path) -> None:
        (tmp_path / "src").mkdir()
        (tmp_path / "app").mkdir()
        (tmp_path / "app" / "Form.tsx").write_text('import { x } from "@platform/mobile/captcha";', encoding="utf-8")
        api = 'export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "";'
        match = _TURNSTILE_DEFAULT.search(api)
        assert _shows_captcha(tmp_path)
        assert match is None or not _TURNSTILE_SITE_KEY.fullmatch(match.group(1))

    def test_there_are_apps_to_check(self) -> None:
        assert self._CAPTCHA_APPS

    @pytest.mark.parametrize("app", _CAPTCHA_APPS)
    def test_the_default_is_a_real_site_key(self, app: str) -> None:
        match = _TURNSTILE_DEFAULT.search(_read("apps", app, "mobile", "src", "constants", "api.ts"))
        assert match, f"apps/{app}/mobile/src/constants/api.ts has no `TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? \"0x...\"`."
        assert _TURNSTILE_SITE_KEY.fullmatch(match.group(1)), (
            f"apps/{app}/mobile/src/constants/api.ts defaults TURNSTILE_SITE_KEY to {match.group(1)!r}. "
            "Set it to the website's Turnstile site key (the public `0x...` value: TURNSTILE_SITE_KEY in the "
            f"backend's apps/{app}/backend/.env.docker, or the widget in the Cloudflare dashboard). "
            "Empty means the phone sends no captcha token and the backend rejects sign-up and password reset."
        )

    @pytest.mark.parametrize("value", ["0x4AAAAAAFKb87tduSPLSZ88", "0x4AAAAAAA_a-Bcdefgh"])
    def test_a_site_key_is_accepted(self, value: str) -> None:
        assert _TURNSTILE_SITE_KEY.fullmatch(value)

    @pytest.mark.parametrize("value", ["", "0x", "0x1", "TODO", "1x4AAAAAAAAAAAAAAAAA"])
    def test_anything_else_is_refused(self, value: str) -> None:
        assert not _TURNSTILE_SITE_KEY.fullmatch(value)


class TestPhoneTwoStepMatchesServerErrors:
    """The phone tells these errors apart by their exact text, so a reworded server
    message would quietly turn "no setup in progress" into "wrong code"."""

    _CONSTANTS = _REPO_ROOT / "packages" / "shared-mobile" / "src" / "constants" / "twoStep.ts"
    _SERVER_FILES = [
        _REPO_ROOT / "packages" / "shared-backend" / "platform_shared" / "api" / "totp_router.py",
        _REPO_ROOT / "packages" / "shared-backend" / "platform_shared" / "auth" / "require_current_password.py",
    ]

    def test_every_detail_the_phone_reads_is_one_the_server_sends(self) -> None:
        constants = self._CONSTANTS.read_text(encoding="utf-8")
        block = re.search(r"TWO_STEP_DETAILS = \{(.*?)\} as const", constants, re.S)
        assert block, f"TWO_STEP_DETAILS not found in {self._CONSTANTS}"
        details = re.findall(r':\s*"([^"]+)"', block.group(1))
        assert details, "TWO_STEP_DETAILS is empty"
        server = "\n".join(path.read_text(encoding="utf-8") for path in self._SERVER_FILES)
        missing = [detail for detail in details if f'"{detail}"' not in server]
        assert not missing, f"the server no longer sends: {missing}"

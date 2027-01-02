"""Conformance: the iOS Share extension's Swift matches the app's reader of its drop box, and keeps its promises.

No Swift is compiled in CI, so these read the .swift files in `targets/share` against the TypeScript the app imports
the notes with (`src/constants/sharedInbox.ts`, `parseSharedCapture.ts`, `sharedInboxOwner.ts`) and the API client's
text limit. A value that moves on one side alone makes the app drop every note the extension writes.
"""
from __future__ import annotations

import json
import plistlib
import re
from pathlib import Path

import pytest

from tests.conformance_support import _PHONE_APP_MOBILE_DIRS, _REPO_ROOT, _WIDGET_SHARE_COPIES

_MOBILES = [
    mobile
    for mobile in (_REPO_ROOT.joinpath(*parts) for parts in _PHONE_APP_MOBILE_DIRS)
    if (mobile / "targets" / "share").is_dir()
]
_IDS = lambda path: path.relative_to(_REPO_ROOT).as_posix()  # noqa: E731

_APP_GROUP_KEY = "com.apple.security.application-groups"
_SWIFT_LITERAL = r'static let {name}\s*=\s*(?:"([^"]*)"|([0-9_]+))'
# Top-level declarations only: nested types are indented.
_TOP_LEVEL_TYPE = re.compile(r"^(?:final\s+|public\s+|private\s+|fileprivate\s+)*(?:struct|class|enum|actor|protocol|extension)\s", re.MULTILINE)
# What the extension must never reach for: it holds no tokens, makes no network or keychain calls, and logs nothing.
_FORBIDDEN = {
    "network": re.compile(r"\bURLSession\b|\bURLRequest\b|\bNWConnection\b|\bWKWebView\b|\bNSURLConnection\b"),
    "keychain": re.compile(r"\bSecItem\w*\b|\bkSecClass\w*\b|keychain", re.IGNORECASE),
    "logging": re.compile(r"\bprint\s*\(|\bdebugPrint\s*\(|\bNSLog\s*\(|\bos_log\b|\bLogger\s*\(|\bdump\s*\("),
    "force unwrap or cast": re.compile(r"\btry!|\bas!|\w\)?!\s*(?:\.|\)|,|$)", re.MULTILINE),
    "writing an image": re.compile(r"\bUIImage\w*Representation\b|\bjpegData\b|\bpngData\b|\bCGImageDestination\w*\b"),
    "own-website link": re.compile(r"WEB_BASE_URL|myfreeapps\.org", re.IGNORECASE),
}


def _share(mobile: Path) -> Path:
    return mobile / "targets" / "share"


def _swift(mobile: Path) -> dict[str, str]:
    return {path.name: path.read_text(encoding="utf-8") for path in sorted(_share(mobile).glob("*.swift"))}


def _swift_literal(source: str, name: str) -> str | int:
    match = re.search(_SWIFT_LITERAL.format(name=re.escape(name)), source)
    assert match, f"ShareConstants.swift has no `static let {name} = <literal>`."
    return match.group(1) if match.group(1) is not None else int(match.group(2).replace("_", ""))


def _ts_string(source: str, name: str) -> str:
    match = re.search(rf'export const {re.escape(name)}\s*=\s*"([^"]*)"', source)
    assert match, f"sharedInbox.ts has no string constant {name}."
    return match.group(1)


def _ts_block(source: str, name: str) -> dict[str, str | int]:
    block = re.search(rf"export const {re.escape(name)}\s*=\s*\{{(.*?)\}} as const;", source, re.DOTALL)
    assert block, f"sharedInbox.ts has no `{name}` block."
    return {
        key: int(value) if value.isdigit() else value.strip('"')
        for key, value in re.findall(r'([A-Z0-9_]+):\s*("[^"]*"|\d+)', block.group(1))
    }


def _ts_numeric(source: str, name: str) -> int:
    match = re.search(rf"export const {re.escape(name)}\s*=\s*([0-9_]+)", source)
    assert match, f"no numeric constant {name}."
    return int(match.group(1).replace("_", ""))


def test_there_is_a_share_extension_to_check() -> None:
    assert _MOBILES, "No phone app has targets/share, so the checks below would pass on nothing."


@pytest.mark.parametrize("mobile", _MOBILES, ids=_IDS)
class TestSwiftConstantsEqualTheTypeScriptReader:
    def _constants(self, mobile: Path) -> str:
        return _swift(mobile)["ShareConstants.swift"]

    def _inbox_ts(self, mobile: Path) -> str:
        return (mobile / "src" / "constants" / "sharedInbox.ts").read_text(encoding="utf-8")

    def test_container_group_id(self, mobile: Path) -> None:
        assert _swift_literal(self._constants(mobile), "appGroup") == _ts_string(self._inbox_ts(mobile), "SHARED_INBOX_APP_GROUP")

    def test_file_and_directory_names(self, mobile: Path) -> None:
        paths = _ts_block(self._inbox_ts(mobile), "SHARED_INBOX_PATHS")
        swift = self._constants(mobile)
        assert _swift_literal(swift, "ownerFile") == paths["OWNER_FILE"]
        assert _swift_literal(swift, "inboxDirectory") == paths["INBOX_DIR"]
        assert _swift_literal(swift, "v1Directory") == paths["INBOX_V1_DIR"]
        assert _swift_literal(swift, "tmpDirectory") == paths["INBOX_TMP_DIR"]
        assert _swift_literal(swift, "fileSuffix") == _ts_string(self._inbox_ts(mobile), "SHARED_CAPTURE_FILE_SUFFIX")

    def test_version(self, mobile: Path) -> None:
        assert _swift_literal(self._constants(mobile), "captureVersion") == _ts_block(self._inbox_ts(mobile), "SHARED_CAPTURE_VERSION")["V1"]

    def test_pending_cap_is_the_importers_per_run_cap(self, mobile: Path) -> None:
        # One import run can always take every waiting file, so a full drop box drains in a single run.
        assert _swift_literal(self._constants(mobile), "pendingFilesMax") == _ts_numeric(self._inbox_ts(mobile), "SHARED_INBOX_MAX_FILES_PER_RUN")

    def test_text_limit_is_the_servers(self, mobile: Path) -> None:
        limits = (mobile.parent / "api-client" / "src" / "constants" / "entryLimits.ts").read_text(encoding="utf-8")
        assert _swift_literal(self._constants(mobile), "textMaxUTF16") == _ts_numeric(limits, "ENTRY_TEXT_MAX_LENGTH")

    def test_a_cut_note_says_the_limit_it_was_cut_to(self, mobile: Path) -> None:
        limit = _swift_literal(self._constants(mobile), "textMaxUTF16")
        assert f"{limit:,}" in _swift_literal(_swift(mobile)["ShareCopy.swift"], "tooLong")  # type: ignore[operator]

    def test_note_file_fields_are_the_ones_parse_v1_reads(self, mobile: Path) -> None:
        reader = (mobile / "src" / "features" / "outbox" / "parseSharedCapture.ts").read_text(encoding="utf-8")
        destructured = re.search(r"const \{([^}]*)\} = fields;", reader)
        assert destructured, "parseSharedCapture.ts no longer destructures `fields`: update this test with it."
        read = {part.split(":")[0].strip() for part in destructured.group(1).split(",") if part.strip()}
        read.add("v")  # read before the version's reader runs: `value.v`
        assert re.search(r"\bvalue\.v\b", reader)
        field = self._field_block(mobile, "Field")
        assert set(field.values()) == read, f"the extension writes {sorted(field.values())}, the app reads {sorted(read)}."

    def test_owner_file_fields_are_the_ones_the_app_writes(self, mobile: Path) -> None:
        owner_ts = (mobile / "src" / "types" / "SharedInboxOwner.ts").read_text(encoding="utf-8")
        in_ts = set(re.findall(r"^\s*(?:readonly\s+)?(\w+)\??:", owner_ts, re.MULTILINE))
        assert set(self._field_block(mobile, "OwnerField").values()) == in_ts

    def _field_block(self, mobile: Path, name: str) -> dict[str, str]:
        block = re.search(rf"enum {name} \{{(.*?)\n  \}}", self._constants(mobile), re.DOTALL)
        assert block, f"ShareConstants.swift has no nested `enum {name}`."
        return dict(re.findall(r'static let (\w+)\s*=\s*"([^"]*)"', block.group(1)))


@pytest.mark.parametrize("mobile", _MOBILES, ids=_IDS)
class TestEntitlementsAndPlists:
    def test_app_group_is_on_the_app_and_the_share_target_only(self, mobile: Path) -> None:
        group = _ts_string((mobile / "src" / "constants" / "sharedInbox.ts").read_text(encoding="utf-8"), "SHARED_INBOX_APP_GROUP")
        entitlements = json.loads((mobile / "app.json").read_text(encoding="utf-8"))["expo"]["ios"]["entitlements"]
        assert entitlements.get(_APP_GROUP_KEY) == [group], "the app needs the App Group to read the drop box."
        assert set(entitlements) == {_APP_GROUP_KEY}, "no keychain sharing or other capability: the extension holds no tokens."
        config = (_share(mobile) / "expo-target.config.js").read_text(encoding="utf-8")
        assert re.search(r'type:\s*"share"', config)
        assert re.search(rf'"{re.escape(_APP_GROUP_KEY)}":\s*\["{re.escape(group)}"\]', config)
        assert "keychain-access-groups" not in config
        widget = mobile / "targets" / "widget" / "expo-target.config.js"
        if widget.is_file():
            text = widget.read_text(encoding="utf-8")
            assert re.search(rf'"{re.escape(_APP_GROUP_KEY)}":\s*\["{re.escape(group)}"\]', text), "the Jot control writes into the drop box."
            assert "keychain-access-groups" not in text, "the widget holds no tokens."

    def test_share_bundle_id_is_the_apps_with_a_suffix(self, mobile: Path) -> None:
        config = (_share(mobile) / "expo-target.config.js").read_text(encoding="utf-8")
        assert re.search(r'bundleIdentifier:\s*"\.share"', config)

    def test_activation_rule_is_an_explicit_dictionary(self, mobile: Path) -> None:
        info = plistlib.loads((_share(mobile) / "Info.plist").read_bytes())
        extension = info["NSExtension"]
        assert extension["NSExtensionPointIdentifier"] == "com.apple.share-services"
        assert extension["NSExtensionPrincipalClass"] == "$(PRODUCT_MODULE_NAME).ShareViewController"
        assert (_share(mobile) / "ShareViewController.swift").is_file()
        rule = extension["NSExtensionAttributes"]["NSExtensionActivationRule"]
        assert rule == {
            "NSExtensionActivationSupportsText": True,
            "NSExtensionActivationSupportsWebURLWithMaxCount": 1,
            "NSExtensionActivationSupportsImageWithMaxCount": 5,
        }, "text, one web link and up to five images; no files or movies, and never TRUEPREDICATE."

    def test_photo_cap_is_the_activation_rules(self, mobile: Path) -> None:
        info = plistlib.loads((_share(mobile) / "Info.plist").read_bytes())
        rule = info["NSExtension"]["NSExtensionAttributes"]["NSExtensionActivationRule"]
        assert _swift_literal(_swift(mobile)["ShareConstants.swift"], "maxPhotos") == rule["NSExtensionActivationSupportsImageWithMaxCount"]

    def test_privacy_manifest_declares_no_tracking_and_only_apis_the_code_calls(self, mobile: Path) -> None:
        manifest = plistlib.loads((_share(mobile) / "PrivacyInfo.xcprivacy").read_bytes())
        assert manifest["NSPrivacyTracking"] is False
        assert manifest["NSPrivacyTrackingDomains"] == [] and manifest["NSPrivacyCollectedDataTypes"] == []
        declared = {entry["NSPrivacyAccessedAPIType"] for entry in manifest["NSPrivacyAccessedAPITypes"]}
        source = "\n".join(_swift(mobile).values())
        # Each required-reason API family and the calls that make it one. A call needs its declaration; a declaration needs its call.
        families = {
            "NSPrivacyAccessedAPICategoryFileTimestamp": r"creationDate|modificationDate|contentModificationDateKey|creationDateKey|\bstat\(|attributesOfItem|getattrlist",
            "NSPrivacyAccessedAPICategoryUserDefaults": r"\bUserDefaults\b",
            "NSPrivacyAccessedAPICategoryDiskSpace": r"volumeAvailableCapacity|systemFreeSize|statfs|NSURLVolume\w*Key",
            "NSPrivacyAccessedAPICategorySystemBootTime": r"systemUptime|mach_absolute_time|ProcessInfo\.processInfo\.systemUptime",
        }
        called = {api for api, pattern in families.items() if re.search(pattern, source)}
        assert called == declared, f"the manifest declares {sorted(declared)} but the code calls {sorted(called)}."


@pytest.mark.parametrize("mobile", _MOBILES, ids=_IDS)
class TestTheExtensionKeepsItsPromises:
    def test_one_type_per_file(self, mobile: Path) -> None:
        crowded = {name: len(_TOP_LEVEL_TYPE.findall(text)) for name, text in _swift(mobile).items() if len(_TOP_LEVEL_TYPE.findall(text)) > 1}
        assert not crowded, f"one type per file: {crowded}."

    @pytest.mark.parametrize("what", sorted(_FORBIDDEN))
    def test_never_does(self, mobile: Path, what: str) -> None:
        found = {
            name: sorted({m.group(0).strip() for m in _FORBIDDEN[what].finditer(_without_comments(text))})
            for name, text in _swift(mobile).items()
            if _FORBIDDEN[what].search(_without_comments(text))
        }
        assert not found, f"the Share extension must never use {what}: {found}."

    def test_counts_and_caps_in_utf16_units(self, mobile: Path) -> None:
        sources = {name: _without_comments(text) for name, text in _swift(mobile).items()}
        # String.count counts grapheme clusters, which is fewer than the UTF-16 units the server's limit is checked in.
        wrong = {name for name, text in sources.items() if re.search(r"\b(?:text|note|shared|cleaned)\.count\b", text)}
        assert not wrong, f"count a note with text.utf16.count, never String.count: {sorted(wrong)}."
        assert "utf16.count" in sources["ShareModel.swift"] and "utf16.count" in sources["TextSanitizer.swift"]

    def test_notes_are_written_to_tmp_then_renamed_with_complete_protection_and_no_backup(self, mobile: Path) -> None:
        writer = _swift(mobile)["InboxWriter.swift"]
        assert "completeFileProtection" in writer
        assert "case .complete: return .completeFileProtection" in writer
        assert "isExcludedFromBackup = true" in writer
        assert "container.tmp" in writer and "moveItem" in writer


_TS_CONTROL_NAMES = {
    "TAB": "tab",
    "NEWLINE": "newline",
    "CARRIAGE_RETURN": "carriageReturn",
    "LAST_C0": "lastC0",
    "DEL": "delete",
    "LAST_C1": "lastC1",
}


def _ts_number(source: str, name: str) -> int:
    match = re.search(rf"const {name}\s*=\s*(0x[0-9a-fA-F]+|\d+);", source)
    assert match, f"stripControlCharacters.ts has no numeric `const {name}`."
    return int(match.group(1), 0)


def _swift_number(source: str, name: str) -> int:
    match = re.search(rf"static let {name}: UInt32 = (0x[0-9a-fA-F]+|\d+)", source)
    assert match, f"TextSanitizer.swift has no `static let {name}: UInt32 = <number>`."
    return int(match.group(1), 0)


@pytest.mark.parametrize("mobile", _MOBILES, ids=_IDS)
class TestTheSwiftCleaningIsTheAppsCleaning:
    """A note the extension calls saved but the app then drops as empty or invalid is a lost note."""

    def test_control_character_bounds_equal_strip_control_characters_ts(self, mobile: Path) -> None:
        ts = (mobile / "src" / "utils" / "stripControlCharacters.ts").read_text(encoding="utf-8")
        swift = _swift(mobile)["TextSanitizer.swift"]
        for ts_name, swift_name in _TS_CONTROL_NAMES.items():
            assert _swift_number(swift, swift_name) == _ts_number(ts, ts_name), f"{swift_name} differs from {ts_name}."
        # The same three comparisons in the same shape: C0 but tab/newline/CR, then DEL through the last C1.
        assert "value <= lastC0" in swift and "value >= delete && value <= lastC1" in swift

    def test_trim_removes_what_javascript_trim_removes(self, mobile: Path) -> None:
        reader = (mobile / "src" / "features" / "outbox" / "parseSharedCapture.ts").read_text(encoding="utf-8")
        assert re.search(r"stripControlCharacters\(text\)", reader) and 'cleaned.trim() === ""' in reader, (
            "parseSharedCapture.ts no longer strips then trim()s; update TextSanitizer.noteText to match."
        )
        swift = _without_comments(_swift(mobile)["TextSanitizer.swift"])
        # JS trim() = Unicode Zs, tab, LF, VT, FF, CR, U+2028, U+2029 and U+FEFF. Foundation's set has all but U+FEFF.
        assert "CharacterSet.whitespacesAndNewlines" in swift
        assert 'CharacterSet(charactersIn: "\\u{FEFF}")' in swift
        assert "trimmingCharacters(in: trimmed)" in swift

    def test_strip_runs_before_trim(self, mobile: Path) -> None:
        swift = _without_comments(_swift(mobile)["TextSanitizer.swift"])
        assert re.search(r"stripControlCharacters\(text\)\.trimmingCharacters", swift)


@pytest.mark.parametrize("mobile", _MOBILES, ids=_IDS)
class TestTheExtensionEndsCleanly:
    def test_save_rechecks_who_is_signed_in(self, mobile: Path) -> None:
        model = _without_comments(_swift(mobile)["ShareModel.swift"])
        save = model[model.index("func save()") :]
        assert "container.readOwner()?.ownerId == owner.ownerId" in save
        assert save.index("readOwner()") < save.index("InboxWriter")

    def test_the_request_ends_once_and_a_swipe_down_cannot_end_it(self, mobile: Path) -> None:
        controller = _without_comments(_swift(mobile)["ShareViewController.swift"])
        assert "isModalInPresentation = true" in controller
        finish = controller[controller.index("func finish(") :]
        assert "guard !closed else { return }" in finish and finish.index("closed = true") < finish.index("completeRequest")

    def test_a_failed_write_and_old_tmp_files_leave_nothing_behind(self, mobile: Path) -> None:
        writer = _without_comments(_swift(mobile)["InboxWriter.swift"])
        attempt = writer[writer.index("do {") : writer.index("} catch")]
        assert "data.write(" in attempt, "the write must sit inside the do/catch that removes the staged file."
        assert "removeStaleStagedFiles" in writer and "staleAfter: TimeInterval = 60" in writer

    def test_vision_runs_off_the_main_actor_on_its_own_queue(self, mobile: Path) -> None:
        reader = _without_comments(_swift(mobile)["PhotoTextReader.swift"])
        assert "DispatchQueue(label:" in reader and "queue.async" in reader


# The drop box code the widget's Jot control compiles too. Each is a byte-identical copy of the Share extension's file, so
# the two can't read or write notes differently; edit the share copy and copy it over.
_WIDGET_COPIES = _WIDGET_SHARE_COPIES
_WIDGET_NEVER = ("network", "keychain", "logging", "force unwrap or cast", "own-website link")


def _widget(mobile: Path) -> Path:
    return mobile / "targets" / "widget"


def _widget_swift(mobile: Path, name: str) -> str:
    return (_widget(mobile) / name).read_text(encoding="utf-8")


@pytest.mark.parametrize("mobile", _MOBILES, ids=_IDS)
class TestTheWidgetsJotControlWritesTheSameNote:
    """The Jot control's intent saves a note from Control Center or the Lock Screen without opening the app, through the
    same code as the Share extension. A drift in that code is a note the app drops or a cleaning the app doesn't do."""

    @pytest.mark.parametrize("name", _WIDGET_COPIES)
    def test_the_drop_box_code_is_the_share_extensions_byte_for_byte(self, mobile: Path, name: str) -> None:
        assert _widget_swift(mobile, name) == _swift(mobile)[name], f"targets/widget/{name} differs from targets/share/{name}: copy the share file over it."

    def test_the_widget_has_its_own_privacy_manifest_for_the_apis_that_code_calls(self, mobile: Path) -> None:
        manifest = plistlib.loads((_widget(mobile) / "PrivacyInfo.xcprivacy").read_bytes())
        assert manifest == plistlib.loads((_share(mobile) / "PrivacyInfo.xcprivacy").read_bytes())
        assert manifest["NSPrivacyTracking"] is False and manifest["NSPrivacyCollectedDataTypes"] == []

    def test_a_full_drop_box_refuses_a_new_note_in_both_writers(self, mobile: Path) -> None:
        writer = _without_comments(_swift(mobile)["InboxWriter.swift"])
        check = writer.index("ShareConstants.pendingFilesMax")
        assert writer.index("fileExists(atPath: destination.path)") < check < writer.index("data.write("), "count pending files before writing, but never refuse a retry of a note already there."
        assert "throw ShareError.inboxFull" in writer
        assert "catch ShareError.inboxFull" in _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        assert "ShareCopy.inboxFull" in _without_comments(_swift(mobile)["ShareModel.swift"])
        assert _swift_literal(_swift(mobile)["ShareCopy.swift"], "inboxFull") == _swift_literal(_widget_swift(mobile, "WidgetCopy.swift"), "jotInboxFull")

    def test_directories_are_created_with_a_protection_that_works_on_a_locked_phone(self, mobile: Path) -> None:
        writer = _without_comments(_swift(mobile)["InboxWriter.swift"])
        assert "attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]" in writer

    def test_the_two_controls_have_distinct_names_and_descriptions(self, mobile: Path) -> None:
        copy = _widget_swift(mobile, "WidgetCopy.swift")
        names = {key: _swift_literal(copy, key) for key in ("jotControlName", "openLabel", "controlDescription", "openControlDescription")}
        assert len(set(names.values())) == 4, names
        assert "ControlWidgetConfiguration" in _widget_swift(mobile, "JotControl.swift") and "WidgetCopy.jotControlName" in _widget_swift(mobile, "JotControl.swift")
        assert "WidgetCopy.openLabel" in _widget_swift(mobile, "OpenControl.swift")

    def test_the_intent_never_opens_the_app_and_is_allowed_on_a_locked_phone(self, mobile: Path) -> None:
        intent = _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        assert "static let openAppWhenRun = false" in intent
        assert "authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed" in intent
        assert "OpenURLIntent" not in intent and "OpensIntent" not in intent

    def test_the_intent_writes_a_new_file_the_phone_can_create_while_locked(self, mobile: Path) -> None:
        intent = _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        # `complete` protection can't create a file while the phone is locked; completeUnlessOpen can, and the file is
        # unreadable again once it is closed.
        assert "InboxWriter(container: container, protection: .completeUnlessOpen)" in intent
        writer = _without_comments(_swift(mobile)["InboxWriter.swift"])
        assert "var protection: Protection = .complete" in writer, "the Share extension's notes stay `complete`."

    def test_the_intent_only_writes_and_never_reads_a_note(self, mobile: Path) -> None:
        intent = _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        assert not re.search(r"contentsOfDirectory|Data\(contentsOf|String\(contentsOf|enumerator\(|\.v1\b", intent), (
            "the intent may write one new note and read the owner-id file, never list or read a note."
        )

    def test_the_intent_checks_who_is_signed_in_before_asking_and_before_writing(self, mobile: Path) -> None:
        intent = _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        assert intent.index("readOwner()") < intent.index("$note.requestValue(") < intent.rindex("readOwner()") < intent.index("InboxWriter(")
        assert "var note: String?" in intent, "a required parameter makes the system ask before the intent can check the owner."

    def test_the_intent_cleans_and_caps_the_note_like_the_share_extension(self, mobile: Path) -> None:
        intent = _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        assert "TextSanitizer.noteText(from: words)" in intent
        assert "text.utf16.count <= ShareConstants.textMaxUTF16" in intent
        assert not re.search(r"\b(?:text|note|words)\.count\b", intent)

    @pytest.mark.parametrize("what", _WIDGET_NEVER)
    def test_the_intent_never_does(self, mobile: Path, what: str) -> None:
        source = _without_comments(_widget_swift(mobile, "JotTextIntent.swift"))
        assert not _FORBIDDEN[what].search(source), f"the Jot intent must never use {what}."

    def test_the_controls_run_the_right_intents(self, mobile: Path) -> None:
        assert "ControlWidgetButton(action: JotTextIntent())" in _widget_swift(mobile, "JotControl.swift")
        assert "ControlWidgetButton(action: OpenCaptureIntent())" in _widget_swift(mobile, "OpenControl.swift")
        bundle = _widget_swift(mobile, "QuickListWidgets.swift")
        assert "JotControl()" in bundle and "OpenControl()" in bundle
        assert "#available(iOS 18.0, *)" in bundle and _widget_swift(mobile, "JotTextIntent.swift").count("@available(iOS 18.0, *)") >= 1


def _without_comments(source: str) -> str:
    return re.sub(r"//[^\n]*", "", source)

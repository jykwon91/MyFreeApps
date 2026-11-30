"""Every phone sheet's scroll view clears Android's navigation bar.

A sheet (anything rendered in SheetModal) fills the screen edge to edge on Android, and React Native doesn't pad
scroll content for the navigation bar there, so a plain ScrollView or SectionList leaves the sheet's last control
behind it. Sheets scroll with SheetScrollView, SheetFlatList, KeyboardAwareScroll or ScrollWithPinnedBar, which pad for
it (a FlatList may also scroll with KeyboardAwareScroll through renderScrollComponent).

A sheet built on a wrapper (a component that renders SheetModal around its children, like FormSheet) is checked too.
"""
import re
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SOURCES = sorted(
    path
    for path in [*_REPO_ROOT.glob("apps/*/mobile/src/**/*.tsx"), *_REPO_ROOT.glob("packages/shared-mobile/src/**/*.tsx")]
    if "__tests__" not in path.parts
)
_TEXT = {path: path.read_text(encoding="utf-8") for path in _SOURCES}
_DIRECT_SHEETS = {path for path, source in _TEXT.items() if "<SheetModal" in source}
_WRAPPERS = {path.stem for path in _DIRECT_SHEETS if "children" in _TEXT[path]}
_SHEETS = sorted(
    path
    for path, source in _TEXT.items()
    if path in _DIRECT_SHEETS or any(re.search(rf"<{name}\b", source) for name in _WRAPPERS)
)
_PLAIN_IMPORT = re.compile(r'import\s*\{([^}]*)\}\s*from\s*"(react-native|react-native-gesture-handler)"')
_PLAIN_JSX = re.compile(r"<Animated\.(ScrollView|FlatList|SectionList)\b")
_FLAT_LIST = re.compile(r"(?<![\w.])<FlatList\b")
_KEYBOARD_AWARE_SCROLL = re.compile(r"renderScrollComponent=\{[^}]*KeyboardAwareScroll")


def _imported_names(source: str) -> set[str]:
    return {
        name.strip().split(" as ")[0].strip()
        for match in _PLAIN_IMPORT.finditer(source)
        for name in match.group(1).split(",")
    }


def _flat_list_elements(source: str) -> list[str]:
    """The source of each <FlatList, from its tag up to the next one."""
    starts = [match.start() for match in _FLAT_LIST.finditer(source)]
    return [source[start:end] for start, end in zip(starts, [*starts[1:], len(source)])]


def test_there_are_sheets_to_check() -> None:
    assert len(_SHEETS) > 10
    assert "CookSheet" in _WRAPPERS


@pytest.mark.parametrize("sheet", _SHEETS, ids=lambda path: str(path.relative_to(_REPO_ROOT)))
def test_a_sheet_scrolls_with_a_view_that_clears_the_navigation_bar(sheet: Path) -> None:
    source = _TEXT[sheet]
    name = sheet.relative_to(_REPO_ROOT)
    plain = _imported_names(source) & {"ScrollView", "SectionList"}
    plain |= {match.group(0)[1:] for match in _PLAIN_JSX.finditer(source)}
    assert not plain, (
        f"{name} scrolls with {', '.join(sorted(plain))}, which leaves the last control behind Android's navigation "
        "bar. Use SheetScrollView, SheetFlatList, KeyboardAwareScroll or ScrollWithPinnedBar from @platform/mobile."
    )
    for element in _flat_list_elements(source):
        assert _KEYBOARD_AWARE_SCROLL.search(element), (
            f"{name} has a FlatList that doesn't clear Android's navigation bar. Use SheetFlatList from "
            "@platform/mobile, or scroll it with KeyboardAwareScroll through renderScrollComponent."
        )

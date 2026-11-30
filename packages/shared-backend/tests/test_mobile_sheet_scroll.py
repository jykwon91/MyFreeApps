"""Every phone sheet's scroll view clears Android's navigation bar.

A sheet (anything rendered in SheetModal) fills the screen edge to edge on Android, and React Native doesn't pad
scroll content for the navigation bar there, so a plain ScrollView or SectionList leaves the sheet's last control
behind it. Sheets scroll with SheetScrollView, SheetFlatList, KeyboardAwareScroll or ScrollWithPinnedBar, which pad for
it (a FlatList may also scroll with KeyboardAwareScroll through renderScrollComponent).
"""
import re
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SOURCES = sorted(
    [*_REPO_ROOT.glob("apps/*/mobile/src/**/*.tsx"), *_REPO_ROOT.glob("packages/shared-mobile/src/components/*.tsx")]
)
_SHEETS = [path for path in _SOURCES if "<SheetModal" in path.read_text(encoding="utf-8")]
_REACT_NATIVE_IMPORT = re.compile(r'import\s*\{([^}]*)\}\s*from\s*"react-native"')


def _react_native_names(source: str) -> set[str]:
    return {name.strip() for match in _REACT_NATIVE_IMPORT.finditer(source) for name in match.group(1).split(",")}


def test_there_are_sheets_to_check() -> None:
    assert len(_SHEETS) > 10


@pytest.mark.parametrize("sheet", _SHEETS, ids=lambda path: str(path.relative_to(_REPO_ROOT)))
def test_a_sheet_scrolls_with_a_view_that_clears_the_navigation_bar(sheet: Path) -> None:
    source = sheet.read_text(encoding="utf-8")
    names = _react_native_names(source)
    plain = names & {"ScrollView", "SectionList"}
    assert not plain, (
        f"{sheet.relative_to(_REPO_ROOT)} scrolls with {', '.join(sorted(plain))}, which leaves the last control behind "
        "Android's navigation bar. Use SheetScrollView, SheetFlatList, KeyboardAwareScroll or ScrollWithPinnedBar from @platform/mobile."
    )
    if re.search(r"<FlatList\s", source):
        assert "renderScrollComponent={(props) => <KeyboardAwareScroll" in source, (
            f"{sheet.relative_to(_REPO_ROOT)} has a FlatList that doesn't clear Android's navigation bar. Use SheetFlatList "
            "from @platform/mobile, or scroll it with KeyboardAwareScroll through renderScrollComponent."
        )

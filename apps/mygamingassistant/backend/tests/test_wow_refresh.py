"""The WoW Forever refresh: choosing the build, pinning it, and describing changes."""
from __future__ import annotations

import json
import subprocess
from datetime import date
from pathlib import Path

import pytest

from scripts.wow_paths import WOW_DATA_PATH
from scripts.wow_refresh import __main__ as refresh
from scripts.wow_refresh.__main__ import APP_DIR, newest_build, newest_release, record_newest, repin, write_data_refresh
from scripts.wow_talents import blizzard_api
from scripts.wow_refresh.report import (
    DATA_REFRESH_FILE,
    SECTIONS,
    _changed_generated_files,
    _strip_provenance,
    diff_section,
)
from scripts.wow_world_map import sources

FOOD = next(s for s in SECTIONS if s.title == "Food and drink")
FLIGHTS = next(s for s in SECTIONS if s.title == "Flight points")


def test_newest_build_goes_by_publish_date_not_list_order() -> None:
    builds = {"wowf": [
        {"version": "1.60.1.70532", "created_at": "2026-10-21 16:45:08"},
        {"version": "1.60.1.70707", "created_at": "2026-10-30 03:20:13"},
        {"version": "1.60.1.70245", "created_at": "2026-10-13 21:18:10"},
    ]}
    assert newest_build(builds, "wowf") == "1.60.1.70707"


def test_a_missing_branch_fails_instead_of_looking_up_to_date() -> None:
    with pytest.raises(SystemExit, match="wowf"):
        newest_build({"wow": []}, "wowf")


def test_repin_replaces_only_the_two_builds() -> None:
    text = 'WAGO_BRANCH = "wowf"\nWAGO_BUILD = "1"\nWAGO_ERA_BRANCH = "e"\nWAGO_ERA_BUILD = "2"\n'
    assert repin(text, build="3", era_build="4") == (
        'WAGO_BRANCH = "wowf"\nWAGO_BUILD = "3"\nWAGO_ERA_BRANCH = "e"\nWAGO_ERA_BUILD = "4"\n'
    )


def test_repin_fails_when_a_pin_is_missing() -> None:
    with pytest.raises(SystemExit, match="WAGO_ERA_BUILD"):
        repin('WAGO_BUILD = "1"\n', build="3", era_build="4")


def test_diff_names_added_removed_and_changed_rows() -> None:
    old = {"foods": [{"id": 1, "name": "Bread", "heal": 10}, {"id": 2, "name": "Fish", "heal": 5}]}
    new = {"foods": [{"id": 1, "name": "Bread", "heal": 20}, {"id": 3, "name": "Stew", "heal": 7}]}
    assert diff_section(FOOD, old, new) == [
        "- added: Stew",
        "- changed: Bread (heal)",
        "- removed: Fish",
    ]


def test_diff_reads_rows_stored_as_arrays() -> None:
    old = {"nodeColumns": ["id", "name"], "nodes": [[2, "Stormwind"]]}
    new = {"nodeColumns": ["id", "name"], "nodes": [[2, "Stormwind"], [9, "Riverglades"]]}
    assert diff_section(FLIGHTS, old, new) == ["- added: Riverglades"]


def test_a_new_build_number_alone_is_not_a_data_change() -> None:
    old = {"source": "build 1", "foods": []}
    new = {"source": "build 2", "foods": []}
    assert _strip_provenance(old) == _strip_provenance(new)


def test_forever_area_triggers_win_and_classic_only_fills_gaps(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake(name: str, *, branch: str = "wowf", build: str = "") -> list[dict[str, str]]:
        if branch == "wowf":
            return [{"ID": "1", "Pos_0": "moved"}]
        return [{"ID": "1", "Pos_0": "old"}, {"ID": "2", "Pos_0": "classic"}]
    monkeypatch.setattr(sources, "wago_table", fake)
    assert sources.area_triggers() == [{"ID": "1", "Pos_0": "moved"}, {"ID": "2", "Pos_0": "classic"}]


def test_changed_files_cover_deleted_and_added_data_but_nothing_else(tmp_path: Path) -> None:
    def git(*args: str) -> None:
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=tmp_path, check=True, capture_output=True)

    data = tmp_path / WOW_DATA_PATH
    data.mkdir(parents=True)
    (data / "same.json").write_text('{"source": "build 1", "rows": [1]}', encoding="utf-8")
    (data / "gone.json").write_text("{}", encoding="utf-8")
    (tmp_path / "tsconfig.json").write_text("{}", encoding="utf-8")
    git("init", "-q")
    git("add", ".")
    git("commit", "-qm", "base")

    (data / "same.json").write_text('{"source": "build 2", "rows": [1]}', encoding="utf-8")
    (data / "gone.json").unlink()
    (data / "new.json").write_text("{}", encoding="utf-8")
    (tmp_path / "tsconfig.json").write_text("{ // not JSON\n}", encoding="utf-8")

    assert _changed_generated_files(tmp_path) == [f"{WOW_DATA_PATH}/gone.json", f"{WOW_DATA_PATH}/new.json"]


def test_data_refresh_records_the_build_and_day(tmp_path: Path) -> None:
    path = tmp_path / "dataRefresh.json"
    write_data_refresh(path, build="1.60.1.70999", on=date(2026, 11, 9))
    assert json.loads(path.read_text(encoding="utf-8")) == {
        "clientBuild": "1.60.1.70999",
        "refreshedOn": "2026-11-09",
        "newestKnownBuild": "1.60.1.70999",
        "newestKnownOn": "2026-11-09",
    }


def test_data_refresh_records_a_newer_build_the_site_has_not_pinned(tmp_path: Path) -> None:
    path = tmp_path / "dataRefresh.json"
    write_data_refresh(path, build="1.60.1.70999", on=date(2026, 11, 9))
    record_newest(path, ("1.60.1.71346", date(2026, 12, 9)))
    assert json.loads(path.read_text(encoding="utf-8")) == {
        "clientBuild": "1.60.1.70999",
        "refreshedOn": "2026-11-09",
        "newestKnownBuild": "1.60.1.71346",
        "newestKnownOn": "2026-12-09",
    }


def test_newest_release_names_the_build_and_the_day_it_appeared() -> None:
    builds = {"wowf": [
        {"version": "1.60.1.71309", "created_at": "2026-12-05 00:57:08"},
        {"version": "1.60.1.71346", "created_at": "2026-12-09 00:58:07"},
    ]}
    assert newest_release(builds, "wowf") == ("1.60.1.71346", date(2026, 12, 9))


def test_committed_data_refresh_names_the_pinned_build() -> None:
    committed = json.loads((APP_DIR / DATA_REFRESH_FILE).read_text(encoding="utf-8"))
    assert committed["clientBuild"] == sources.WAGO_BUILD
    date.fromisoformat(committed["refreshedOn"])
    date.fromisoformat(committed["newestKnownOn"])
    assert committed["newestKnownBuild"]


def test_the_refresh_date_alone_is_not_a_data_change(tmp_path: Path) -> None:
    def git(*args: str) -> None:
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=tmp_path, check=True, capture_output=True)

    refresh = tmp_path / DATA_REFRESH_FILE
    refresh.parent.mkdir(parents=True)
    write_data_refresh(refresh, build="1", on=date(2026, 11, 1))
    git("init", "-q")
    git("add", ".")
    git("commit", "-qm", "base")

    write_data_refresh(refresh, build="2", on=date(2026, 11, 9))
    assert _changed_generated_files(tmp_path) == []


def test_apply_stops_before_repinning_without_blizzard_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(blizzard_api.settings, "blizzard_client_secret", "")

    def no_network() -> None:
        raise AssertionError("apply fetched builds before checking the credentials")

    monkeypatch.setattr(refresh, "fetch_builds", no_network)
    with pytest.raises(SystemExit, match="BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET are not set"):
        refresh.apply(art=False, hotfix_cache=None, quest_cache=None, creature_cache=None)


def test_item_pages_are_built_after_the_quests_index_they_read() -> None:
    steps = [step[0] for step in refresh.generators(art=False, hotfix_cache=Path("h"), quest_cache=Path("q"), creature_cache=Path("c"))]
    assert steps.index("scripts.wow_quests.build") < steps.index("scripts.wow_item_pages.build")


def test_recipe_reagent_evidence_is_fetched_before_every_reagent_reader() -> None:
    steps = [step[0] for step in refresh.generators(art=False, hotfix_cache=Path("h"), quest_cache=Path("q"), creature_cache=Path("c"))]
    evidence = steps.index("scripts.wow_professions.recipe_reagents")
    for reader in ("scripts.wow_food.build", "scripts.wow_professions.build", "scripts.wow_professions.cooldowns", "scripts.wow_item_pages.build"):
        assert evidence < steps.index(reader), reader


def test_clear_hotfix_downloads_forgets_only_the_hotfixed_exports(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sources, "CACHE_DIR", tmp_path)
    (tmp_path / "1.60.1.1").mkdir()
    for name in ("SpellReagents.hotfixes.csv", "SpellReagents.csv"):
        (tmp_path / "1.60.1.1" / name).write_text("ID\n", encoding="utf-8")
    sources.clear_hotfix_downloads("1.60.1.1")
    assert sorted(p.name for p in (tmp_path / "1.60.1.1").iterdir()) == ["SpellReagents.csv"]


@pytest.mark.parametrize("verdict", [0, 1])
def test_apply_ends_with_the_item_check_and_takes_its_result(monkeypatch: pytest.MonkeyPatch, verdict: int, tmp_path: Path) -> None:
    ran: list[str] = []
    monkeypatch.setattr(sources, "CACHE_DIR", tmp_path)

    def run(command: list[str], **_kwargs: object) -> subprocess.CompletedProcess[str]:
        ran.append(command[2])
        return subprocess.CompletedProcess(command, verdict if command[2] == refresh.VERIFY[0] else 0)

    monkeypatch.setattr(refresh.subprocess, "run", run)
    monkeypatch.setattr(refresh, "blizzard_credentials", lambda: ("id", "secret"))
    for name in ("hotfix_cache_path", "quest_cache_path", "creature_cache_path"):
        monkeypatch.setattr(refresh, name, lambda _value: Path("cache"))
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {
        sources.WAGO_BRANCH: [{"version": "1", "created_at": "2026-11-01 00:00:00"}],
        sources.WAGO_ERA_BRANCH: [{"version": "2", "created_at": "2026-11-01 00:00:00"}],
    })
    monkeypatch.setattr(refresh, "repin", lambda text, **_kwargs: text)
    monkeypatch.setattr(Path, "write_text", lambda *_args, **_kwargs: 0)
    monkeypatch.setattr(refresh, "render_report", lambda _app_dir: "")
    steps: list[str] = []
    monkeypatch.setattr(refresh, "write_table_check", lambda *_args, **_kwargs: steps.append("table check"))
    monkeypatch.setattr(refresh, "write_record", lambda: steps.append("provenance record"))

    assert refresh.apply(art=False, hotfix_cache=None, quest_cache=None, creature_cache=None) == verdict
    assert ran[-1] == "scripts.wow_verify.build"
    assert steps == ["table check", "provenance record"]


def test_check_record_writes_the_newest_build_the_table_check_and_the_provenance_record(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    refresh_file = tmp_path / DATA_REFRESH_FILE
    refresh_file.parent.mkdir(parents=True)
    write_data_refresh(refresh_file, build="1.60.1.70999", on=date(2026, 11, 9))
    monkeypatch.setattr(refresh, "APP_DIR", tmp_path)
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {sources.WAGO_BRANCH: [{"version": "1.60.1.71500", "created_at": "2026-12-09 00:58:07"}]})
    steps: list[str] = []
    monkeypatch.setattr(refresh, "write_table_check", lambda build, *_args, **_kwargs: steps.append(f"table check {build}"))
    monkeypatch.setattr(refresh, "write_record", lambda: steps.append("provenance record"))

    assert refresh.check(record=True) == refresh.EXIT_NEW_BUILD
    assert json.loads(refresh_file.read_text(encoding="utf-8"))["newestKnownBuild"] == "1.60.1.71500"
    assert steps == ["table check 1.60.1.71500", "provenance record"]

    steps.clear()
    refresh.check(record=False)
    assert steps == []


def _failing_table_check(*_args: object, **_kwargs: object) -> None:
    raise SystemExit("wago.tools has no AreaPOI")


def test_a_failing_table_check_leaves_the_refresh_record_as_committed_in_check_record(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    refresh_file = tmp_path / DATA_REFRESH_FILE
    refresh_file.parent.mkdir(parents=True)
    write_data_refresh(refresh_file, build="1.60.1.70999", on=date(2026, 11, 9))
    before = refresh_file.read_bytes()
    monkeypatch.setattr(refresh, "APP_DIR", tmp_path)
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {sources.WAGO_BRANCH: [{"version": "1.60.1.71500", "created_at": "2026-12-09 00:58:07"}]})
    monkeypatch.setattr(refresh, "write_table_check", _failing_table_check)
    monkeypatch.setattr(refresh, "write_record", lambda: pytest.fail("the provenance record must not be written after a stop"))

    with pytest.raises(SystemExit, match="AreaPOI"):
        refresh.check(record=True)

    assert refresh_file.read_bytes() == before


def test_a_failing_table_check_leaves_the_refresh_record_as_committed_in_apply(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    refresh_file = tmp_path / DATA_REFRESH_FILE
    refresh_file.parent.mkdir(parents=True)
    write_data_refresh(refresh_file, build="1.60.1.70999", on=date(2026, 11, 9))
    before = refresh_file.read_bytes()
    pins = tmp_path / "sources.py"
    pins.write_text("pins", encoding="utf-8")
    monkeypatch.setattr(sources, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(refresh, "APP_DIR", tmp_path)
    monkeypatch.setattr(refresh, "SOURCES_FILE", pins)
    monkeypatch.setattr(refresh, "repin", lambda text, **_kwargs: text)
    monkeypatch.setattr(refresh.subprocess, "run", lambda command, **_kwargs: subprocess.CompletedProcess(command, 0))
    monkeypatch.setattr(refresh, "blizzard_credentials", lambda: ("id", "secret"))
    for name in ("hotfix_cache_path", "quest_cache_path", "creature_cache_path"):
        monkeypatch.setattr(refresh, name, lambda _value: Path("cache"))
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {
        sources.WAGO_BRANCH: [{"version": "1.60.1.71500", "created_at": "2026-12-09 00:58:07"}],
        sources.WAGO_ERA_BRANCH: [{"version": "2", "created_at": "2026-11-01 00:00:00"}],
    })
    monkeypatch.setattr(refresh, "write_table_check", _failing_table_check)

    with pytest.raises(SystemExit, match="AreaPOI"):
        refresh.apply(art=False, hotfix_cache=None, quest_cache=None, creature_cache=None)

    assert refresh_file.read_bytes() == before


def test_the_accept_flag_reaches_the_table_check(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    refresh_file = tmp_path / DATA_REFRESH_FILE
    refresh_file.parent.mkdir(parents=True)
    write_data_refresh(refresh_file, build="1.60.1.70999", on=date(2026, 11, 9))
    seen: list[object] = []
    monkeypatch.setattr(refresh, "APP_DIR", tmp_path)
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {sources.WAGO_BRANCH: [{"version": "1.60.1.71500", "created_at": "2026-12-09 00:58:07"}]})
    monkeypatch.setattr(refresh, "write_table_check", lambda *_args, **kwargs: seen.append(kwargs["accept_changed_tables"]))
    monkeypatch.setattr(refresh, "write_record", lambda: None)

    refresh.check(record=True, accept_changed_tables=True)

    assert seen == [True]

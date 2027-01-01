"""The dataset provenance record: complete, current and honest about what it doesn't know."""
from __future__ import annotations

import http.client
import io
import json
import os
import shutil
import subprocess
import urllib.error
from datetime import date
from pathlib import Path

import pytest

from scripts import unattended
from scripts.retry_wait import MAX_RETRY_AFTER_SECONDS, retry_wait_seconds
from scripts.wow_paths import WOW_DATA_DIR, WOW_DATA_PATH
from scripts.wow_provenance import build, table_check
from scripts.wow_provenance.committed import committed_json
from scripts.wow_refresh import __main__ as refresh
from scripts.wow_provenance.table_check import TABLE_CHECK_NAME
from scripts.wow_provenance.build import NOT_RECORDED, RECORD_NAME, SOURCES, build_record, dataset_name, render

COMMITTED = json.loads((WOW_DATA_DIR / RECORD_NAME).read_text(encoding="utf-8"))


def test_the_committed_record_is_current() -> None:
    assert (WOW_DATA_DIR / RECORD_NAME).read_text(encoding="utf-8") == render(build_record()), (
        "run `python -m scripts.wow_provenance` and commit the result"
    )


def test_the_record_is_deterministic() -> None:
    assert render(build_record()) == render(build_record())


def test_every_data_file_belongs_to_a_dataset() -> None:
    covered = {row["name"] for row in COMMITTED["datasets"]}
    files = {dataset_name(p) for p in build._json_files(WOW_DATA_DIR)}
    assert files == covered


def test_every_dataset_names_its_source_and_build() -> None:
    for row in COMMITTED["datasets"]:
        assert row["source"] in SOURCES, row["name"]
        if row["source"] == build.HAND_WRITTEN:
            assert row["builtFrom"] is None and row["builtFromBasis"] == "none", row["name"]
        elif row["builtFromBasis"] == NOT_RECORDED:
            assert row["builtFrom"] is None and row["sourceNote"], row["name"]
        else:
            assert row["builtFrom"], row["name"]
            assert row["builtFromBasis"], row["name"]


def test_a_classic_fallback_names_only_tables_that_were_checked() -> None:
    check = COMMITTED["foreverTableCheck"]
    fallbacks = [r for r in COMMITTED["datasets"] if r["role"] == build.CLASSIC_FALLBACK]
    assert fallbacks
    for row in fallbacks:
        tables = row["foreverTables"]
        if tables == build.NOT_CHECKED_TABLES:
            continue
        assert set(tables["notFound"]) <= set(check["tablesNotFound"]), row["name"]
        assert set(tables["found"]) <= set(check["tablesFound"]), row["name"]
        assert tables["notFound"] or tables["found"], row["name"]


def test_datasets_with_no_table_checked_say_so_rather_than_claiming_none() -> None:
    by_name = {r["name"]: r for r in COMMITTED["datasets"]}
    for name in ("spellbook/classic/mage.json", "downrank/classic/ranks.json", "hunterPets/classic/tamableBeasts.json"):
        assert by_name[name]["foreverTables"] == build.NOT_CHECKED_TABLES
    assert by_name["vendors/classic/vendorSources.json"]["foreverTables"]["notFound"] == ["Vendor", "NPCVendor"]
    assert by_name["professions/crafting/classic/trainerSkills.json"]["foreverTables"]["found"] == ["SkillLineAbility"]


def test_the_table_check_is_the_committed_file_not_a_constant() -> None:
    on_disk = json.loads((WOW_DATA_DIR / TABLE_CHECK_NAME).read_text(encoding="utf-8"))
    assert COMMITTED["foreverTableCheck"] == on_disk
    assert "ItemSparse" in on_disk["tablesFound"]
    assert {"Vendor", "TrainerAbility", "JournalEncounterItem"} <= set(on_disk["tablesNotFound"])


def test_a_fallback_claiming_a_table_nobody_asked_about_stops_the_build(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(build.FALLBACK_TABLES, "vendors/classic/vendorSources.json", (("Vendors",), ()))
    with pytest.raises(SystemExit, match="Vendors"):
        build_record()


def test_stale_parts_names_what_differs() -> None:
    current = build_record()
    old = json.loads(json.dumps(current))
    old["datasets"][0]["builtFrom"] = "something else"
    old["pinnedClientBuild"] = "0"
    assert build.stale_parts(old, current) == ["pinnedClientBuild", f"dataset {current['datasets'][0]['name']}"]


def test_the_newest_known_build_is_never_older_than_the_pinned_one() -> None:
    pinned = COMMITTED["pinnedClientBuild"].split(".")
    newest = COMMITTED["newestKnownClientBuild"].split(".")
    assert [int(p) for p in newest] >= [int(p) for p in pinned]


def test_the_item_check_is_on_the_items_dataset() -> None:
    items = next(r for r in COMMITTED["datasets"] if r["name"] == "items/items.json")
    assert items["verifiedAgainst"]["apiBuild"]
    assert items["verifiedAgainst"]["verifiedOn"]


def test_a_dataset_with_no_declared_source_stops_the_build(tmp_path: Path) -> None:
    shutil.copytree(WOW_DATA_DIR, tmp_path / "data", ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    (tmp_path / "data" / "mystery.json").write_text('{"rows": []}', encoding="utf-8")
    with pytest.raises(SystemExit, match="mystery.json"):
        build_record(tmp_path / "data")


def _fake_wago(monkeypatch: pytest.MonkeyPatch, *, missing: set[str]) -> None:
    monkeypatch.setattr(table_check, "table_exists", lambda table, _build, _branch: table not in missing)


def test_a_table_check_with_nothing_new_leaves_the_file_byte_identical(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    path = tmp_path / TABLE_CHECK_NAME
    before = path.read_bytes()

    _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path)

    assert path.read_bytes() == before


def test_a_new_build_or_a_changed_answer_rewrites_the_table_check(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    _write_check("1.60.1.71400", "wowf", date(2026, 12, 15), tmp_path)
    written = json.loads((tmp_path / TABLE_CHECK_NAME).read_text(encoding="utf-8"))
    assert (written["build"], written["checkedOn"]) == ("1.60.1.71400", "2026-12-15")

    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) - {"Vendor"})
    _write_check("1.60.1.71400", "wowf", date(2026, 12, 16), tmp_path)
    written = json.loads((tmp_path / TABLE_CHECK_NAME).read_text(encoding="utf-8"))
    assert "Vendor" in written["tablesFound"] and written["checkedOn"] == "2026-12-16"


def _write_check(build: str, branch: str, on: date, data_dir: Path, **kwargs: object) -> dict[str, object]:
    """What `check --record` does for foreverTableCheck.json: ask, check against the committed answer, write."""
    record = table_check.compute_table_check(build, branch, on, data_dir, **kwargs)  # type: ignore[arg-type]
    (data_dir / TABLE_CHECK_NAME).parent.mkdir(parents=True, exist_ok=True)
    (data_dir / TABLE_CHECK_NAME).write_text(table_check.render_table_check(record), encoding="utf-8")
    return record


@pytest.fixture(autouse=True)
def _tmp_is_a_checkout(tmp_path: Path) -> None:
    """The committed-file lookup asks git, which must be there: make each test's folder a repo (with no commits yet)."""
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True, capture_output=True)


class _Served:
    def __enter__(self) -> "_Served":
        return self

    def __exit__(self, *_a: object) -> None:
        return None

    def read(self, _n: int) -> bytes:
        return b"x"


def _answers(monkeypatch: pytest.MonkeyPatch, *answers: object) -> list[float]:
    """Make urlopen give these answers in turn (an int is an HTTP error, an exception is raised); return the pauses taken."""
    pauses: list[float] = []
    queue = list(answers)
    monkeypatch.setattr(table_check.time, "sleep", pauses.append)

    def urlopen(request: object, timeout: int) -> _Served:
        answer = queue.pop(0)
        if isinstance(answer, tuple):
            code, headers, *body = answer
            raise urllib.error.HTTPError("u", code, "e", headers, io.BytesIO(body[0] if body else b""))
        if isinstance(answer, int):
            raise urllib.error.HTTPError("u", answer, "e", {}, io.BytesIO(b""))  # type: ignore[arg-type]
        if isinstance(answer, BaseException):
            raise answer
        return _Served()

    monkeypatch.setattr(table_check.urllib.request, "urlopen", urlopen)
    return pauses


def test_wago_429_and_5xx_are_retried_but_other_errors_are_not(monkeypatch: pytest.MonkeyPatch) -> None:
    _answers(monkeypatch, 429, 503, "ok")
    assert table_check.table_exists("Vendor", "b", "wowf") is True

    _answers(monkeypatch, 403)
    with pytest.raises(SystemExit, match="403"):
        table_check.table_exists("Vendor", "b", "wowf")


def test_a_429_waits_as_long_as_retry_after_says_and_no_longer_than_the_cap(monkeypatch: pytest.MonkeyPatch) -> None:
    pauses = _answers(monkeypatch, (429, {"Retry-After": "7"}), (429, {"Retry-After": "99999"}), "ok")
    assert table_check.table_exists("Vendor", "b", "wowf") is True
    assert pauses == [7.0, MAX_RETRY_AFTER_SECONDS]


def test_without_retry_after_the_pause_grows_with_each_try(monkeypatch: pytest.MonkeyPatch) -> None:
    pauses = _answers(monkeypatch, 503, (503, {"Retry-After": "soon"}), "ok")
    assert table_check.table_exists("Vendor", "b", "wowf") is True
    assert pauses == [table_check.RETRY_WAIT_SECONDS, table_check.RETRY_WAIT_SECONDS * 2]


def test_a_dropped_connection_and_a_timeout_are_retried(monkeypatch: pytest.MonkeyPatch) -> None:
    pauses = _answers(monkeypatch, urllib.error.URLError("reset"), TimeoutError("slow"), "ok")
    assert table_check.table_exists("Vendor", "b", "wowf") is True
    assert len(pauses) == 2


def test_it_gives_up_after_the_last_try_instead_of_answering_for_wago(monkeypatch: pytest.MonkeyPatch) -> None:
    _answers(monkeypatch, 503, 503, 503)
    with pytest.raises(SystemExit, match="503 after 3 tries"):
        table_check.table_exists("Vendor", "b", "wowf")

    _answers(monkeypatch, *[urllib.error.URLError("down")] * 3)
    with pytest.raises(SystemExit, match="unreachable after 3 tries"):
        table_check.table_exists("Vendor", "b", "wowf")


def test_giving_up_names_the_status_and_what_wago_said_and_logs_each_answer(monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    _answers(monkeypatch, *[(503, {}, b"upstream is down")] * 3)
    with caplog.at_level("WARNING", logger=table_check.logger.name), pytest.raises(SystemExit) as stopped:
        table_check.table_exists("Vendor", "b", "wowf")
    assert "503" in str(stopped.value) and "upstream is down" in str(stopped.value)
    assert [r.getMessage() for r in caplog.records].count("wago.tools Vendor attempt 3: HTTP 503 upstream is down") == 1

    _answers(monkeypatch, (403, {}, b"nope"))
    with pytest.raises(SystemExit, match="403: nope"):
        table_check.table_exists("Vendor", "b", "wowf")


def test_retry_after_nan_or_infinity_falls_back_to_the_backoff() -> None:
    assert retry_wait_seconds("nan", 2, 2.0) == 4.0
    assert retry_wait_seconds("inf", 2, 2.0) == 4.0


def test_a_reset_connection_and_an_early_disconnect_are_retried_and_each_try_is_logged(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    pauses = _answers(monkeypatch, ConnectionResetError("reset"), http.client.RemoteDisconnected("closed"), "ok")
    with caplog.at_level("WARNING", logger=table_check.logger.name):
        assert table_check.table_exists("Vendor", "b", "wowf") is True
    assert len(pauses) == 2
    assert [r.getMessage() for r in caplog.records] == [
        "wago.tools Vendor attempt 1: ConnectionResetError: reset",
        "wago.tools Vendor attempt 2: RemoteDisconnected: closed",
    ]


def test_retry_wait_is_one_rule_for_every_client() -> None:
    assert retry_wait_seconds("7", 1, 2.0) == 7.0
    assert retry_wait_seconds("-3", 1, 2.0) == 0.0
    assert retry_wait_seconds("99999", 1, 2.0) == MAX_RETRY_AFTER_SECONDS
    assert retry_wait_seconds(None, 3, 2.0) == 6.0
    assert retry_wait_seconds("Wed, 21 Oct", 2, 2.0) == 4.0


def test_a_table_the_site_depends_on_going_missing_stops_the_check(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    before = (tmp_path / TABLE_CHECK_NAME).read_bytes()

    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) | {"AreaPOI"})
    with pytest.raises(SystemExit, match="AreaPOI"):
        _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path)
    assert (tmp_path / TABLE_CHECK_NAME).read_bytes() == before


def test_an_answer_that_loses_a_found_table_never_replaces_the_committed_one(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) - {"Vendor"})
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    path = tmp_path / TABLE_CHECK_NAME
    before = path.read_bytes()

    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    with pytest.raises(SystemExit, match="Vendor.*--accept-changed-tables"):
        _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path)
    assert path.read_bytes() == before


def test_a_record_that_drops_a_dataset_or_forgets_a_verification_never_replaces_the_committed_one(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    shutil.copytree(WOW_DATA_DIR, data_dir, ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    target = data_dir / RECORD_NAME
    committed = json.loads(target.read_text(encoding="utf-8"))
    verified = next(row for row in committed["datasets"] if row["verifiedAgainst"])
    committed["datasets"].append({**verified, "name": "gone-dataset", "verifiedAgainst": None})
    target.write_text(json.dumps(committed), encoding="utf-8")
    before = target.read_bytes()

    with pytest.raises(SystemExit, match="gone-dataset"):
        build.write_record(data_dir)
    assert target.read_bytes() == before


def test_a_record_that_forgets_a_verification_is_refused() -> None:
    row = {"name": "items/items.json", "verifiedAgainst": {"apiBuild": "1.60.1.71346"}}
    build.refuse_a_worse_record({"datasets": [row]}, {"datasets": [row]})
    build.refuse_a_worse_record({"datasets": [{**row, "verifiedAgainst": None}]}, {"datasets": [row]})
    forgotten = {"datasets": [{**row, "verifiedAgainst": None}]}
    with pytest.raises(SystemExit, match=r"scripts\.wow_verify\.build") as stopped:
        build.refuse_a_worse_record({"datasets": [row]}, forgotten)
    assert "--accept-removed" not in str(stopped.value)
    with pytest.raises(SystemExit, match=r"scripts\.wow_verify\.build"):
        build.refuse_a_worse_record({"datasets": [row]}, forgotten, frozenset({row["name"]}))


def test_a_dataset_removed_on_purpose_is_accepted_by_name_only(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    shutil.copytree(WOW_DATA_DIR, data_dir, ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    target = data_dir / RECORD_NAME
    committed = json.loads(target.read_text(encoding="utf-8"))
    committed["datasets"].append({**committed["datasets"][0], "name": "old-name"})
    target.write_text(json.dumps(committed), encoding="utf-8")

    with pytest.raises(SystemExit, match=r"python -m scripts.wow_provenance --accept-removed old-name"):
        build.write_record(data_dir)
    with pytest.raises(SystemExit, match="old-name"):
        build.write_record(data_dir, accept_removed=["another-dataset"])

    build.write_record(data_dir, accept_removed=["old-name"])
    assert "old-name" not in {row["name"] for row in json.loads(target.read_text(encoding="utf-8"))["datasets"]}


def test_the_provenance_command_takes_accept_removed(monkeypatch: pytest.MonkeyPatch) -> None:
    accepted: list[list[str]] = []
    monkeypatch.setattr(build, "write_record", lambda *, accept_removed: accepted.append(list(accept_removed)))
    monkeypatch.setattr("sys.argv", ["wow_provenance", "--accept-removed", "a", "--accept-removed", "b"])
    assert build.main() == 0
    assert accepted == [["a", "b"]]


def test_a_table_taken_off_the_expected_list_is_accepted_by_editing_the_list(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) | {"AreaPOI"})
    with pytest.raises(SystemExit, match="edits EXPECTED_PRESENT"):
        _write_check("1.60.1.71500", "wowf", date(2026, 12, 14), tmp_path)

    monkeypatch.setattr(table_check, "EXPECTED_PRESENT", tuple(t for t in table_check.EXPECTED_PRESENT if t != "AreaPOI"))
    written = _write_check("1.60.1.71500", "wowf", date(2026, 12, 14), tmp_path)
    assert "AreaPOI" not in written["tablesFound"] and "AreaPOI" not in written["tablesNotFound"]


def test_editing_the_lists_for_the_committed_build_is_not_a_lost_table(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    monkeypatch.setattr(table_check, "EXPECTED_PRESENT", tuple(t for t in table_check.EXPECTED_PRESENT if t != "TaxiNodes"))

    written = _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path)

    assert "TaxiNodes" not in written["tablesFound"]


def test_the_accept_flag_lets_a_changed_answer_for_the_committed_build_through(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) - {"Vendor"})
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))

    written = _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path, accept_changed_tables=["Vendor"])

    assert "Vendor" in written["tablesNotFound"] and written["checkedOn"] == "2026-12-15"


def test_a_run_with_nothing_new_leaves_every_generated_file_byte_identical(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """What the daily refresh runs when no build is new: `check --record` must not dirty the worktree.

    Runs on a copy, so a failing run can't overwrite the committed data.
    """
    app_dir = tmp_path / "app"
    data_dir = app_dir / WOW_DATA_PATH
    shutil.copytree(WOW_DATA_DIR, data_dir, ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    names = [RECORD_NAME, TABLE_CHECK_NAME, "dataRefresh.json"]
    before = [(data_dir / name).read_bytes() for name in names]
    check = json.loads((data_dir / TABLE_CHECK_NAME).read_text(encoding="utf-8"))
    refresh_record = json.loads((data_dir / "dataRefresh.json").read_text(encoding="utf-8"))
    monkeypatch.setattr(refresh, "APP_DIR", app_dir)
    monkeypatch.setattr(refresh, "WOW_DATA_DIR", data_dir)
    monkeypatch.setattr(refresh, "compute_table_check", lambda b, br, on, **kw: table_check.compute_table_check(b, br, on, data_dir, **kw))
    monkeypatch.setattr(table_check, "table_exists", lambda table, _b, _br: table in check["tablesFound"])
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {"wowf": [{"version": check["build"], "created_at": f"{refresh_record['newestKnownOn']} 00:00:00"}]})
    monkeypatch.setattr(refresh.sources, "WAGO_BUILD", check["build"])

    refresh.check(record=True)

    assert [(data_dir / name).read_bytes() for name in names] == before


def test_the_accept_paths_refuse_to_run_unattended(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("MGA_UNATTENDED", "1")
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) - {"Vendor"})
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    with pytest.raises(SystemExit, match="for a person to run.*MGA_UNATTENDED"):
        _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path, accept_changed_tables=["Vendor"])
    with pytest.raises(SystemExit, match="--accept-removed is for a person to run"):
        build.prepare_record(accept_removed=["old-name"])
    monkeypatch.setattr("sys.argv", ["wow_provenance", "--accept-removed", "old-name"])
    with pytest.raises(SystemExit, match="for a person to run"):
        build.main()


def test_a_person_is_not_stopped_when_the_daily_run_flag_is_unset_or_zero(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    for value in ("", "0"):
        monkeypatch.setenv("MGA_UNATTENDED", value)
        unattended.refuse_when_unattended("--accept-removed")
    monkeypatch.delenv("MGA_UNATTENDED")
    unattended.refuse_when_unattended("--accept-removed")


def test_the_errors_say_a_person_runs_the_command(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.delenv("MGA_UNATTENDED", raising=False)
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) - {"Vendor"})
    _write_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    with pytest.raises(SystemExit, match=r"a person \(never the daily run\) runs .*--accept-changed-tables Vendor"):
        _write_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path)
    row = {"name": "old-name", "verifiedAgainst": None}
    with pytest.raises(SystemExit, match=r"a person \(never the daily run\) to run .*--accept-removed old-name"):
        build.refuse_a_worse_record({"datasets": [row]}, {"datasets": []})


def test_the_daily_run_is_marked_unattended_and_its_runbook_and_prompt_forbid_the_accept_paths() -> None:
    daily = WOW_DATA_DIR.parents[3] / "backend" / "scripts" / "wow_refresh" / "daily"
    assert "$env:MGA_UNATTENDED = '1'" in (daily / "run.ps1").read_text(encoding="utf-8")
    prompt = (daily / "prompt.md").read_text(encoding="utf-8")
    runbook = (WOW_DATA_DIR.parents[3] / "docs" / "wow-forever-refresh.md").read_text(encoding="utf-8")
    leave_open = runbook[runbook.index("Leave the PR open"):]
    for flag in ("--accept-changed-tables", "--accept-removed", "EXPECTED_PRESENT"):
        assert flag in prompt, flag
        assert flag in leave_open, flag


def _commit(repo: Path, relative: str, content: str) -> None:
    """Commit one file in a git repo made in ``repo``, as the real data folder's files are."""
    env = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t", "PATH": os.environ["PATH"], "HOME": str(repo)}
    (repo / relative).parent.mkdir(parents=True, exist_ok=True)
    (repo / relative).write_text(content, encoding="utf-8")
    for command in (["init", "-q"], ["add", relative], ["commit", "-q", "-m", "x"]):
        subprocess.run(["git", *command], cwd=repo, env=env, check=True, capture_output=True)


def test_deleting_the_committed_table_check_does_not_skip_the_lost_table_check(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT) - {"Vendor"})
    found = table_check.check_tables("1.60.1.71346", "wowf", date(2026, 12, 14))
    _commit(tmp_path, TABLE_CHECK_NAME, json.dumps(found))
    (tmp_path / TABLE_CHECK_NAME).unlink()
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))

    with pytest.raises(SystemExit, match="Vendor"):
        table_check.compute_table_check("1.60.1.71346", "wowf", date(2026, 12, 15), tmp_path)


def test_a_table_check_that_was_never_committed_is_simply_written(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _fake_wago(monkeypatch, missing=set(table_check.EXPECTED_ABSENT))
    assert table_check.compute_table_check("1.60.1.71346", "wowf", date(2026, 12, 14), tmp_path)["build"] == "1.60.1.71346"


def test_deleting_the_committed_provenance_record_does_not_skip_the_worse_record_check(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    shutil.copytree(WOW_DATA_DIR, data_dir, ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    committed = json.loads((data_dir / RECORD_NAME).read_text(encoding="utf-8"))
    committed["datasets"].append({**committed["datasets"][0], "name": "gone-dataset"})
    _commit(data_dir, RECORD_NAME, json.dumps(committed))
    (data_dir / RECORD_NAME).unlink()

    with pytest.raises(SystemExit, match="gone-dataset"):
        build.prepare_record(data_dir)


def test_a_record_that_was_never_committed_is_simply_written(tmp_path: Path) -> None:
    assert committed_json(tmp_path / "provenance" / "datasetProvenance.json") is None


def test_an_empty_refresh_or_table_check_in_memory_is_not_read_from_disk() -> None:
    with pytest.raises(KeyError):
        build.build_record(refresh={})


def _apply_on_a_copy(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> tuple[Path, Path, list[str]]:
    """`refresh.apply` with the generators stubbed out and every provenance step real, on a copy of the data folder."""
    app_dir = tmp_path / "app"
    data_dir = app_dir / WOW_DATA_PATH
    shutil.copytree(WOW_DATA_DIR, data_dir, ignore=shutil.ignore_patterns("*.ts", "*.md", "LICENSE"))
    pins = tmp_path / "sources.py"
    pins.write_text("pins", encoding="utf-8")
    check = json.loads((data_dir / TABLE_CHECK_NAME).read_text(encoding="utf-8"))
    ran: list[str] = []
    monkeypatch.setattr(refresh.sources, "CACHE_DIR", tmp_path / "cache")
    monkeypatch.setattr(refresh, "APP_DIR", app_dir)
    monkeypatch.setattr(refresh, "WOW_DATA_DIR", data_dir)
    monkeypatch.setattr(refresh, "SOURCES_FILE", pins)
    monkeypatch.setattr(refresh, "repin", lambda text, **_kwargs: text)
    monkeypatch.setattr(refresh.subprocess, "run", lambda command, **_kwargs: ran.append(command[2]) or subprocess.CompletedProcess(command, 0))
    monkeypatch.setattr(refresh, "blizzard_credentials", lambda: ("id", "secret"))
    for name in ("hotfix_cache_path", "quest_cache_path", "creature_cache_path"):
        monkeypatch.setattr(refresh, name, lambda _value: Path("cache"))
    monkeypatch.setattr(refresh, "refuse_stale_hotfix_cache", lambda _path: None)
    monkeypatch.setattr(refresh, "render_report", lambda _app_dir: "")
    monkeypatch.setattr(refresh, "compute_table_check", lambda b, br, on, **kw: table_check.compute_table_check(b, br, on, data_dir, **kw))
    monkeypatch.setattr(table_check, "table_exists", lambda table, _b, _br: table in check["tablesFound"])
    monkeypatch.setattr(refresh, "fetch_builds", lambda: {
        refresh.sources.WAGO_BRANCH: [{"version": "1.60.1.71500", "created_at": "2026-12-14 00:00:00"}],
        refresh.sources.WAGO_ERA_BRANCH: [{"version": "1.15.9.71313", "created_at": "2026-12-01 00:00:00"}],
    })
    return app_dir, data_dir, ran


def test_apply_writes_the_three_provenance_files_together_after_the_generators(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _app_dir, data_dir, ran = _apply_on_a_copy(monkeypatch, tmp_path)

    assert refresh.apply(art=False, hotfix_cache=None, quest_cache=None, creature_cache=None) == 0

    assert ran[-1] == "scripts.wow_verify.build"
    refresh_record = json.loads((data_dir / "dataRefresh.json").read_text(encoding="utf-8"))
    assert (refresh_record["clientBuild"], refresh_record["newestKnownBuild"]) == ("1.60.1.71500", "1.60.1.71500")
    assert json.loads((data_dir / TABLE_CHECK_NAME).read_text(encoding="utf-8"))["build"] == "1.60.1.71500"
    record = json.loads((data_dir / RECORD_NAME).read_text(encoding="utf-8"))
    assert (record["pinnedClientBuild"], record["foreverTableCheck"]["build"]) == ("1.60.1.71500", "1.60.1.71500")


def test_apply_refused_record_after_the_generators_leaves_the_three_provenance_files_as_committed(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _app_dir, data_dir, ran = _apply_on_a_copy(monkeypatch, tmp_path)
    committed = json.loads((data_dir / RECORD_NAME).read_text(encoding="utf-8"))
    committed["datasets"].append({**committed["datasets"][0], "name": "gone-dataset"})
    (data_dir / RECORD_NAME).write_text(json.dumps(committed), encoding="utf-8")
    names = ["dataRefresh.json", TABLE_CHECK_NAME, RECORD_NAME]
    before = [(data_dir / name).read_bytes() for name in names]

    with pytest.raises(SystemExit, match="gone-dataset"):
        refresh.apply(art=False, hotfix_cache=None, quest_cache=None, creature_cache=None)

    assert ran, "the generators ran before the record was refused"
    assert [(data_dir / name).read_bytes() for name in names] == before


def test_a_path_git_does_not_have_in_head_is_never_committed(tmp_path: Path) -> None:
    assert committed_json(tmp_path / "provenance" / "never.json") is None
    _commit(tmp_path, "tracked.json", "{}")
    assert committed_json(tmp_path / "other.json") is None


def test_a_deleted_tracked_file_is_read_from_head(tmp_path: Path) -> None:
    _commit(tmp_path, "provenance/tracked.json", '{"build": "1"}')
    (tmp_path / "provenance" / "tracked.json").unlink()
    assert committed_json(tmp_path / "provenance" / "tracked.json") == {"build": "1"}


def test_any_other_git_failure_raises_instead_of_skipping_the_comparison(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(
        "scripts.wow_provenance.committed.subprocess.run",
        lambda command, **_kwargs: subprocess.CompletedProcess(command, 128, "", "fatal: not a git repository"),
    )
    with pytest.raises(SystemExit, match="exit 128.*not a git repository"):
        committed_json(tmp_path / "provenance" / "x.json")

    def missing(*_args: object, **_kwargs: object) -> None:
        raise FileNotFoundError("git")

    monkeypatch.setattr("scripts.wow_provenance.committed.subprocess.run", missing)
    with pytest.raises(SystemExit, match="git is not on PATH"):
        committed_json(tmp_path / "x.json")

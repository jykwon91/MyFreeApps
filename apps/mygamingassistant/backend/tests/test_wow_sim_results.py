"""Stored sim results: the runner's cache and post endpoints, and the guild's public read."""
from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import pytest
from httpx import AsyncClient, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.wow.character import WowCharacter
from app.models.wow.guild import WowGuild
from app.models.wow.sim_baseline import WowSimBaseline
from app.models.wow.sim_result import WowSimResult
from app.services.wow.character import character_store_service

from wow_guild_fixtures import GUILD, NOW, OTHER_GUILD, make_fetch

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}
CACHE_PATH = "/wow/sim-export/cache"
RESULTS_PATH = "/wow/sim-export/results"
PUBLIC_PATH = "/wow/guilds/topdeadcenter/sim"

ITEM: dict[str, Any] = {
    "slot": "HEAD", "item_id": 1234, "name": "Test Helm", "quality": "epic", "item_level": 66,
    "inventory_type": "HEAD", "inventory_type_name": "Head", "subclass_name": "Cloth", "binding": None,
    "armor": None, "weapon": None, "stats": [], "enchantments": [], "permanently_enchanted": False,
    "spells": [], "set_name": None, "requirements": [], "durability": None, "durability_low": False,
    "description": None,
}


@pytest.fixture(autouse=True)
def _token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "sim_export_token", TOKEN)


async def _member(
    db: AsyncSession, slug: str, blizzard_id: int, *, guild: dict[str, Any] = GUILD, **sheet: Any,
) -> WowCharacter:
    await character_store_service.record(make_fetch(slug, blizzard_id, guild=guild), now=NOW)
    row = (await db.execute(select(WowCharacter).where(WowCharacter.slug == slug))).scalar_one()
    stored = await db.scalar(select(WowCharacter.sheet).where(WowCharacter.id == row.id))
    row.sheet = {**stored, "level": 60, "items": [ITEM], **sheet}
    await db.flush()
    return row


async def _sheet_hashes(client: AsyncClient) -> dict[str, str]:
    body = (await client.get("/wow/sim-export/members", headers=AUTH)).json()
    return {m["slug"]: m["sheet_hash"] for m in body["members"]}


async def _regear(db: AsyncSession, row: WowCharacter) -> None:
    stored = await db.scalar(select(WowCharacter.sheet).where(WowCharacter.id == row.id))
    row.sheet = {**stored, "items": [{**ITEM, "item_id": 99}]}
    await db.flush()


def _key(n: int) -> str:
    return f"{n:064x}"


def _metric(gain: float, outcome: str = "better", metric_id: str = "dps") -> dict[str, Any]:
    return {"id": metric_id, "outcome": outcome, "gain": gain, "comparisons": [{
        "measure": "dps", "baseline": 100.0, "candidate": 100.0 * (1 + gain), "delta": 100.0 * gain,
        "delta_low": 100.0 * gain - 1, "delta_high": 100.0 * gain + 1, "gain": gain,
        "gain_low": gain - 0.01, "gain_high": gain + 0.01, "outcome": outcome,
    }]}


_ASSUMED: dict[str, Any] = {
    "slot": "trinket1", "source": "Heart of Wyrmthalak", "kind": "Equip", "text": "Procs.", "reason": "No.",
    "rule": "flame-lash", "assumption": "assumed rate: 3 procs a minute",
}


def _craft(name: str, *crafters: str) -> dict[str, Any]:
    return {"slot": "chest", "kind": "enchant", "name": name, "item": None, "crafters": list(crafters)}


def _result(
    candidate_id: int, *, gain: float = 0.02, verdict: str = "upgrade", slot: str = "chest",
    kind: str = "item", key: int | None = None, crafters: Sequence[str] = ("test-character",),
    computed: bool = True, focus: str = "pve", resistance: int | None = None,
    metrics: Sequence[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    outcome = {"verdict": verdict, "iterations": 3000, "metrics": list(metrics or [_metric(gain)])}
    return {
        "focus": focus, "resistance": resistance, "slot": slot, "kind": kind, "candidate_id": candidate_id, "name": f"Thing {candidate_id}",
        "crafters": list(crafters), "needs": None, "cache_key": _key(key if key is not None else candidate_id),
        "not_counted": {
            "gained": [{"slot": slot, "source": "Thing", "kind": "Use", "text": "Does a thing.", "reason": "No."}],
            "lost": [], "assumptions": ["an assumption"],
            "assumed": {"gained": [_ASSUMED], "lost": []},
        },
        "outcome": outcome if computed else None,
    }


def _post_body(
    slug: str, sheet_hash: str, results: list[dict[str, Any]], *, baseline_key: int = 900, computed: bool = True,
    crafts: Sequence[dict[str, Any]] = (), resistance: dict[str, int] | None = None,
) -> dict[str, Any]:
    metrics: list[dict[str, Any]] = [
        {"fight": "target", "dps": 100.0, "tps": 90.0, "hps": 0.0, "deaths": 0.0, "damage_taken": 5.0},
    ]
    for school, worn in (resistance or {}).items():
        metrics.append({
            "fight": f"resist_{school}", "dps": 95.0, "tps": 85.0, "hps": 0.0, "deaths": 1.5,
            "damage_taken": 50.0, "resistance": worn,
        })
    return {"slug": slug, "sheet_hash": sheet_hash, "plan": {
        "mode": "dps", "preset_id": "two_hand_arms",
        "baseline": {
            "cache_key": _key(baseline_key), "not_counted": {"worn": [], "assumed": [_ASSUMED], "abilities": [], "crafts": list(crafts)},
            "metrics": metrics if computed else None,
        },
        "results": results,
    }}


async def _post(client: AsyncClient, body: dict[str, Any]) -> Response:
    return await client.post(RESULTS_PATH, json=body, headers=AUTH)


def _problems(response: Response) -> list[tuple[list[str | int], str]]:
    return [(error["loc"], error["type"]) for error in response.json()["detail"]]


async def _count(db: AsyncSession, model: type) -> int:
    return await db.scalar(select(func.count()).select_from(model))


async def _public(client: AsyncClient) -> dict[str, Any]:
    response = await client.get(PUBLIC_PATH)
    assert response.status_code == 200
    return {m["slug"]: m for m in response.json()["members"]}


def _options(member: dict[str, Any], slot: str = "chest") -> list[int]:
    [found] = [s for s in member["slots"] if s["slot"] == slot]
    return [o["candidate_id"] for o in found["options"]]


@pytest.mark.parametrize(("method", "path"), [("GET", CACHE_PATH), ("POST", RESULTS_PATH)])
async def test_the_internal_endpoints_fail_closed(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch, method: str, path: str,
) -> None:
    body = _post_body("test-character", _key(1), [])
    assert (await client.request(method, path, json=body)).status_code == 401
    wrong = {"Authorization": "Bearer wrong"}
    assert (await client.request(method, path, json=body, headers=wrong)).status_code == 401

    monkeypatch.setattr(settings, "sim_export_token", "")

    assert (await client.request(method, path, json=body, headers=AUTH)).status_code == 404


async def test_each_slot_serves_every_upgrade_then_every_trade_off(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    results = [
        _result(1, gain=0.09, verdict="trade_off"),
        _result(2, gain=0.01),
        _result(3, gain=0.03),
        _result(4, gain=0.50, verdict="not_upgrade"),
        _result(5, gain=0.02, slot="legs"),
    ]

    response = await _post(client, _post_body("test-character", hashes["test-character"], results))

    assert response.status_code == 200
    assert response.json() == {"computed": 5, "unchanged": 0, "removed": 0, "stale_members": 0}
    member = (await _public(client))["test-character"]
    # Upgrades first however large a trade-off's total is, then by gain.
    assert _options(member) == [3, 2, 1]
    assert _options(member, "legs") == [5]
    chest = next(s for s in member["slots"] if s["slot"] == "chest")
    assert chest["tried"] == 4
    # Judged no upgrade, but with an effect of the new item left out.
    assert chest["uncounted"] == ["Thing 4"]
    best = chest["options"][0]
    assert best["verdict"] == "upgrade"
    assert best["metrics"][0]["comparisons"][0]["delta_low"] == pytest.approx(2.0)
    assert best["not_counted"]["gained"][0]["text"] == "Does a thing."
    # What a number takes for granted is served with it.
    assert best["not_counted"]["assumed"] == {"gained": [_ASSUMED], "lost": []}
    assert member["not_counted"]["assumed"] == [_ASSUMED]
    assert member["not_counted"]["assumptions"] == []
    assert member["mode"] == "dps"
    assert member["metrics"][0]["dps"] == 100.0


async def test_what_a_members_numbers_assume_is_served_with_them(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    body = _post_body("test-character", hashes["test-character"], [_result(1)])
    assumption = "No talent points are spent, so the talents are the SM/DS preset's."
    body["plan"]["baseline"]["not_counted"]["assumptions"] = [assumption]

    assert (await _post(client, body)).status_code == 200

    assert (await _public(client))["test-character"]["not_counted"]["assumptions"] == [assumption]


async def test_an_item_judged_no_upgrade_is_not_served_as_an_option(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    results = [_result(1, gain=0.5, verdict="not_upgrade"), _result(2, gain=-0.1, verdict="trade_off")]

    await _post(client, _post_body("test-character", hashes["test-character"], results))

    assert _options((await _public(client))["test-character"]) == [2]


async def test_an_enchant_judged_no_upgrade_is_served_after_the_upgrades(client: AsyncClient, db: AsyncSession) -> None:
    # Under the sim's threshold it is still a gain on an empty enchant slot; the reader shows it only there.
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    results = [
        _result(1, gain=0.003, verdict="not_upgrade", kind="enchant"),
        _result(2, gain=0.02, kind="enchant"),
        _result(3, gain=0.004, verdict="not_upgrade"),
    ]

    await _post(client, _post_body("test-character", hashes["test-character"], results))

    member = (await _public(client))["test-character"]
    chest = next(s for s in member["slots"] if s["slot"] == "chest")
    assert [(o["kind"], o["candidate_id"], o["verdict"]) for o in chest["options"]] == [
        ("enchant", 2, "upgrade"), ("enchant", 1, "not_upgrade"),
    ]


async def test_crafts_that_were_not_compared_are_served_with_the_crafters_still_in_the_guild(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    crafts = [_craft("Both", "gone-guy", "test-character"), _craft("Nobody left", "gone-guy")]

    response = await _post(client, _post_body("test-character", hashes["test-character"], [_result(1)], crafts=crafts))

    assert response.status_code == 200
    member = (await _public(client))["test-character"]
    assert member["not_counted"]["crafts"] == [_craft("Both", "test-character")]


async def test_a_baseline_stored_without_crafts_reads_as_none(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    body = _post_body("test-character", hashes["test-character"], [_result(1)])
    del body["plan"]["baseline"]["not_counted"]["crafts"]

    assert (await _post(client, body)).status_code == 200

    assert (await _public(client))["test-character"]["not_counted"]["crafts"] == []


async def test_a_result_is_one_per_member_slot_kind_and_candidate(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    await _member(db, "tiny-john", 2)
    hashes = await _sheet_hashes(client)
    same_id = [
        _result(7, slot="ring1", key=1), _result(7, slot="ring2", key=2),
        _result(7, slot="ring1", kind="enchant", key=3),
    ]

    for slug in ("test-character", "tiny-john"):
        assert (await _post(client, _post_body(slug, hashes[slug], same_id))).status_code == 200

    assert await _count(db, WowSimResult) == 6
    twice = _post_body("test-character", hashes["test-character"], [_result(7), _result(7, key=8)])
    response = await _post(client, twice)
    assert response.status_code == 422
    # The runner logs where and what, never what was sent: the type has to say which rule refused it.
    assert _problems(response) == [(["body", "plan"], "duplicate_candidate")]


def _survival(gain: float, outcome: str = "better") -> dict[str, Any]:
    comparison = {
        "baseline": 1.5, "candidate": 1.5 * (1 - gain), "delta": -1.5 * gain, "delta_low": -1.5 * gain - 0.1,
        "delta_high": -1.5 * gain + 0.1, "gain": gain, "gain_low": gain - 0.01, "gain_high": gain + 0.01,
        "outcome": outcome,
    }
    damage = {**comparison, "baseline": 50.0, "candidate": 50.0 * (1 - gain), "outcome": outcome}
    return {"id": "survival", "outcome": outcome, "gain": gain, "comparisons": [
        {"measure": "deaths", **comparison}, {"measure": "damageTaken", **damage},
    ]}


async def test_each_resistance_fight_is_served_apart_from_the_usual_ranking(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    fire = [_survival(0.2), _metric(-0.01, "worse")]
    results = [
        _result(1, gain=0.02),
        # The same cloak enchant, judged for the usual ranking and in the fire fight.
        _result(2, gain=0.0, verdict="not_upgrade", slot="cloak", kind="enchant", key=20),
        _result(2, verdict="trade_off", slot="cloak", kind="enchant", key=21, focus="fire", resistance=45,
                metrics=fire),
        _result(3, slot="cloak", kind="enchant", key=30, focus="fire", resistance=40,
                metrics=[_survival(0.1), _metric(0.0, "same")]),
        _result(4, slot="cloak", kind="enchant", key=40, focus="frost", resistance=20,
                metrics=[_survival(0.05)]),
    ]
    body = _post_body("test-character", hashes["test-character"], results, resistance={"fire": 30, "nature": 0, "frost": 5})

    response = await _post(client, body)

    assert response.status_code == 200, response.text
    assert await _count(db, WowSimResult) == 5
    member = (await _public(client))["test-character"]
    # The usual ranking holds no resistance fight's result.
    assert _options(member) == [1]
    assert [s["slot"] for s in member["slots"]] == ["chest", "cloak"]
    assert _options(member, "cloak") == []
    by_school = {r["school"]: r for r in member["resistance"]}
    assert list(by_school) == ["fire", "nature", "frost"]
    assert by_school["fire"]["worn"] == 30
    [cloak] = by_school["fire"]["slots"]
    # An upgrade before a trade-off, each with the resistance it would give.
    assert [(o["candidate_id"], o["verdict"], o["resistance"]) for o in cloak["options"]] == [
        (3, "upgrade", 40), (2, "trade_off", 45),
    ]
    assert by_school["nature"] == {"school": "nature", "worn": 0, "slots": []}
    assert [o["candidate_id"] for o in by_school["frost"]["slots"][0]["options"]] == [4]
    assert member["metrics"][1]["resistance"] == 30


async def test_a_healer_is_judged_on_three_numbers_in_a_resistance_fight(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    metrics = [_survival(0.1), _metric(0.0, "same", "healing_tank"), _metric(0.0, "same", "healing_raid")]
    result = _result(1, slot="cloak", kind="enchant", focus="nature", resistance=15, metrics=metrics)

    response = await _post(client, _post_body("test-character", hashes["test-character"], [result], resistance={"nature": 0}))

    assert response.status_code == 200
    [nature] = (await _public(client))["test-character"]["resistance"]
    assert [m["id"] for m in nature["slots"][0]["options"][0]["metrics"]] == ["survival", "healing_tank", "healing_raid"]


async def test_a_resistance_result_without_its_fight_in_the_baseline_is_refused(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    result = _result(1, slot="cloak", kind="enchant", focus="fire", resistance=15, metrics=[_survival(0.1)])

    response = await _post(client, _post_body("test-character", hashes["test-character"], [result], resistance={"frost": 0}))

    assert response.status_code == 422
    assert _problems(response) == [(["body", "plan"], "resistance_fight_missing")]
    assert await _count(db, WowSimBaseline) == 0


async def test_a_school_with_no_worn_resistance_stored_is_not_served(client: AsyncClient, db: AsyncSession) -> None:
    """A stored baseline from before the resistance fights, posted as unchanged: nothing is shown without the
    member's own figure."""
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    assert (await _post(client, _post_body("test-character", hashes["test-character"], [_result(1)]))).status_code == 200
    result = _result(2, slot="cloak", kind="enchant", focus="fire", resistance=15, metrics=[_survival(0.1)])

    body = _post_body("test-character", hashes["test-character"], [_result(1), result], computed=False)
    assert (await _post(client, body)).status_code == 200

    assert (await _public(client))["test-character"]["resistance"] == []


@pytest.mark.parametrize(
    ("fight", "problem"),
    [
        ({"fight": "target"}, (["body", "plan", "baseline"], "duplicate_fight")),
        ({"fight": "resist_fire"}, (["body", "plan", "baseline", "metrics", 1], "resistance_mismatch")),
        ({"fight": "target", "resistance": 5}, (["body", "plan", "baseline", "metrics", 1], "resistance_mismatch")),
        (
            {"fight": "resist_shadow", "resistance": 5},
            (["body", "plan", "baseline", "metrics", 1, "fight"], "literal_error"),
        ),
    ],
)
async def test_a_malformed_fight_is_refused(
    client: AsyncClient, db: AsyncSession, fight: dict[str, Any], problem: tuple[list[str | int], str],
) -> None:
    await _member(db, "test-character", 1)
    body = _post_body("test-character", (await _sheet_hashes(client))["test-character"], [_result(1)])
    metrics = body["plan"]["baseline"]["metrics"]
    metrics.append({**metrics[0], **fight})

    response = await _post(client, body)
    assert response.status_code == 422
    assert _problems(response) == [problem]
    assert await _count(db, WowSimBaseline) == 0


async def test_posting_again_changes_nothing(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    hashes = await _sheet_hashes(client)
    body = _post_body("test-character", hashes["test-character"], [_result(1), _result(2)])
    await _post(client, body)
    first = await _public(client)

    response = await _post(client, body)

    assert response.json() == {"computed": 2, "unchanged": 0, "removed": 0, "stale_members": 0}
    assert await _public(client) == first
    assert (await _count(db, WowSimBaseline), await _count(db, WowSimResult)) == (1, 2)


async def test_cached_results_keep_their_numbers_and_take_new_crafters(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)
    await _member(db, "tiny-john", 2)
    hashes = await _sheet_hashes(client)
    await _post(client, _post_body("test-character", hashes["test-character"], [_result(1), _result(2)]))
    before = (await _public(client))["test-character"]

    cache = (await client.get(CACHE_PATH, headers=AUTH)).json()

    assert cache == {"members": [{"slug": "test-character", "baseline_key": _key(900), "result_keys": [_key(1), _key(2)]}]}
    again = _post_body(
        "test-character", hashes["test-character"], [_result(1, computed=False, crafters=("tiny-john",))], computed=False,
    )

    response = await _post(client, again)

    assert response.json() == {"computed": 0, "unchanged": 1, "removed": 1, "stale_members": 0}
    after = (await _public(client))["test-character"]
    assert after["computed_at"] == before["computed_at"]
    [option] = after["slots"][0]["options"]
    assert option["crafters"] == ["tiny-john"]
    assert option["metrics"] == before["slots"][0]["options"][0]["metrics"]


@pytest.mark.parametrize("unknown", ["result", "key", "baseline"])
async def test_numbers_left_out_for_an_unknown_key_are_refused(
    client: AsyncClient, db: AsyncSession, unknown: str,
) -> None:
    await _member(db, "test-character", 1)
    sheet_hash = (await _sheet_hashes(client))["test-character"]
    await _post(client, _post_body("test-character", sheet_hash, [_result(1)]))
    bodies = {
        "result": _post_body("test-character", sheet_hash, [_result(2, computed=False)]),
        "key": _post_body("test-character", sheet_hash, [_result(1, key=55, computed=False)]),
        "baseline": _post_body("test-character", sheet_hash, [_result(1)], baseline_key=901, computed=False),
    }

    response = await _post(client, bodies[unknown])

    assert (response.status_code, response.json()["detail"]) == (409, "unknown_cache_key")
    assert _options((await _public(client))["test-character"]) == [1]


async def test_a_changed_sheet_hides_refuses_and_then_drops_old_results(
    client: AsyncClient, db: AsyncSession,
) -> None:
    row = await _member(db, "test-character", 1)
    await _member(db, "tiny-john", 2)
    hashes = await _sheet_hashes(client)
    old = _post_body("test-character", hashes["test-character"], [_result(1)])
    await _post(client, old)
    await _regear(db, row)

    assert await _public(client) == {}
    assert (await client.get(CACHE_PATH, headers=AUTH)).json() == {"members": []}
    refused = await _post(client, old)
    assert (refused.status_code, refused.json()["detail"]) == (409, "stale_sheet")

    response = await _post(client, _post_body("tiny-john", hashes["tiny-john"], [_result(1)]))

    assert response.json()["stale_members"] == 1
    assert (await _count(db, WowSimBaseline), await _count(db, WowSimResult)) == (1, 1)


async def test_the_new_sheets_results_replace_the_old_ones(client: AsyncClient, db: AsyncSession) -> None:
    row = await _member(db, "test-character", 1)
    await _post(client, _post_body("test-character", (await _sheet_hashes(client))["test-character"], [_result(1)]))
    await _regear(db, row)
    sheet_hash = (await _sheet_hashes(client))["test-character"]

    # The old row's key is not a cache hit for the new sheet.
    cached = _post_body("test-character", sheet_hash, [_result(1, computed=False)], computed=False)
    assert (await _post(client, cached)).json()["detail"] == "unknown_cache_key"
    assert (await _post(client, _post_body("test-character", sheet_hash, [_result(2)]))).status_code == 200

    assert _options((await _public(client))["test-character"]) == [2]
    assert await _count(db, WowSimResult) == 1


async def test_a_member_who_cannot_be_simulated_has_nothing_stored(client: AsyncClient, db: AsyncSession) -> None:
    await _member(db, "test-character", 1)
    sheet_hash = (await _sheet_hashes(client))["test-character"]
    await _post(client, _post_body("test-character", sheet_hash, [_result(1)]))

    response = await _post(client, {"slug": "test-character", "sheet_hash": sheet_hash, "plan": None})

    assert response.json()["removed"] == 1
    assert (await _count(db, WowSimBaseline), await _count(db, WowSimResult)) == (0, 0)


async def test_only_level_60_members_of_the_operators_guild_can_be_posted(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)
    await _member(db, "tiny-john", 2, level=59)
    await _member(db, "away-guy", 3, guild=OTHER_GUILD)

    for slug in ("tiny-john", "away-guy", "no-body"):
        response = await _post(client, _post_body(slug, _key(1), []))
        assert (response.status_code, response.json()["detail"]) == (404, "member_not_found")


async def test_the_public_read_follows_the_guild_help_visibility(client: AsyncClient, db: AsyncSession) -> None:
    assert (await client.get(PUBLIC_PATH)).status_code == 404

    await _member(db, "test-character", 1)
    crafter = await _member(db, "tiny-john", 2)
    hashes = await _sheet_hashes(client)
    results = [_result(1, crafters=("tiny-john",)), _result(2, gain=0.01, crafters=("tiny-john", "test-character"))]
    await _post(client, _post_body("test-character", hashes["test-character"], results))

    assert (await client.get("/wow/guilds/other-guild/sim")).json() == {"detail": "guild_not_found"}

    crafter.gone_at = NOW
    await db.flush()
    member = (await _public(client))["test-character"]
    assert _options(member) == [2]
    assert member["slots"][0]["options"][0]["crafters"] == ["test-character"]

    guild = (await db.execute(select(WowGuild).where(WowGuild.blizzard_guild_id == GUILD["id"]))).scalar_one()
    guild.gone_at = NOW
    await db.flush()
    assert await _public(client) == {}


async def test_the_public_read_needs_no_token_in_serve_only_mode(
    serve_only_client: AsyncClient, db: AsyncSession,
) -> None:
    await _member(db, "test-character", 1)

    assert (await serve_only_client.get(PUBLIC_PATH)).json() == {"members": []}
    assert (await serve_only_client.get(CACHE_PATH, headers=AUTH)).json() == {"members": []}


@pytest.mark.parametrize(
    "change",
    [
        {"slot": "tabard"}, {"kind": "gem"}, {"candidate_id": -1}, {"cache_key": "abc"}, {"surprise": 1},
        {"focus": "shadow", "resistance": 10}, {"resistance": 10}, {"focus": "fire"},
        {"focus": "fire", "resistance": -1},
    ],
)
async def test_a_malformed_result_is_refused(
    client: AsyncClient, db: AsyncSession, change: dict[str, Any],
) -> None:
    await _member(db, "test-character", 1)
    sheet_hash = (await _sheet_hashes(client))["test-character"]

    response = await _post(client, _post_body("test-character", sheet_hash, [{**_result(1), **change}]))

    assert response.status_code == 422
    assert await _count(db, WowSimBaseline) == 0

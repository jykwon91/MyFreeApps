"""Characterisation tests for the slug-to-id resolution behind the lineup routes.

Pins the responses of the three routes that turn slugs into ids before querying:

- ``GET /api/lineups``                                     (game / map / zone / utility / agent slugs)
- ``GET /api/games/{game}/maps/{map}/zone-density``        (game / map / utility slugs)
- ``GET /api/lineups/pending``                             (game slug)

Written before the slug lookups moved from the route into the repository layer,
so the move is provably behaviour-preserving: an unknown slug on the list route
is an empty list (not a 404), an unknown slug on the density route is a 404, a
utility/agent slug list that resolves to nothing is "no filter" rather than
"match nothing", and slugs never resolve across games.
"""
from __future__ import annotations

import uuid
from unittest.mock import MagicMock, patch

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.game.agent import Agent
from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.map_zone import MapZone
from app.models.game.utility_type import UtilityType
from app.models.user.user import User


@pytest.fixture(autouse=True)
def mock_storage():
    mock = MagicMock()
    mock.bucket = settings.minio_bucket
    mock.generate_presigned_url.return_value = "https://minio.example.com/signed-read-url"
    with (
        patch("app.services.game.lineup_service.get_storage", return_value=mock),
        patch("app.services.game.lineup_url_signing.get_storage", return_value=mock),
    ):
        yield mock


@pytest_asyncio.fixture
async def auth_client(client: AsyncClient, db: AsyncSession) -> AsyncClient:
    from fastapi_users.password import PasswordHelper

    email = "slug-filters-test@example.com"
    password = "testpassword123!"
    db.add(
        User(
            email=email,
            hashed_password=PasswordHelper().hash(password),
            is_verified=True,
            is_active=True,
        )
    )
    await db.flush()
    resp = await client.post(
        "/api/auth/jwt/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    if resp.status_code != 200:
        pytest.skip(f"Could not authenticate test user: {resp.status_code} {resp.text}")
    client.headers["Authorization"] = f"Bearer {resp.json()['access_token']}"
    return client


@pytest_asyncio.fixture
async def world(db: AsyncSession) -> dict:
    """Two games sharing the map slug ``shared-map`` and the zone slug ``a-site``.

    ``slug-game`` holds four accepted lineups:
      smoke   -> zone a-site, side_a
      flash   -> zone b-site, side_b
      recon   -> zone a-site, side_a, a utility that belongs to agent ``sova``
      anyside -> zone b-site, side "any", smoke
    and a ``solo-map`` that ``other-game`` does not have. ``other-game`` has its
    own ``molotov`` utility, ``sova`` agent and ``shared-map`` (zone ``o-site``).
    """
    game = Game(slug="slug-game", name="Slug Game", side_a_label="T", side_b_label="CT")
    other = Game(slug="other-game", name="Other Game", side_a_label="T", side_b_label="CT")
    db.add_all([game, other])
    await db.flush()

    map_obj = Map(game_id=game.id, slug="shared-map", name="Shared Map")
    other_map = Map(game_id=other.id, slug="shared-map", name="Other Shared Map")
    solo_map = Map(game_id=game.id, slug="solo-map", name="Solo Map")
    db.add_all([map_obj, other_map, solo_map])
    await db.flush()

    zone_a = MapZone(map_id=map_obj.id, slug="a-site", name="A", polygon_points=[])
    zone_b = MapZone(map_id=map_obj.id, slug="b-site", name="B", polygon_points=[])
    other_zone = MapZone(map_id=other_map.id, slug="o-site", name="O", polygon_points=[])
    db.add_all([zone_a, zone_b, other_zone])
    await db.flush()

    sova = Agent(game_id=game.id, slug="sova", name="Sova")
    other_sova = Agent(game_id=other.id, slug="sova", name="Sova")
    db.add_all([sova, other_sova])
    await db.flush()

    smoke = UtilityType(game_id=game.id, slug="smoke", name="Smoke")
    flash = UtilityType(game_id=game.id, slug="flash", name="Flash")
    recon = UtilityType(game_id=game.id, slug="recon", name="Recon", agent_id=sova.id)
    molotov = UtilityType(game_id=other.id, slug="molotov", name="Molotov")
    db.add_all([smoke, flash, recon, molotov])
    await db.flush()

    async def _lineup(title: str, zone: MapZone, util: UtilityType, side: str, **kw) -> Lineup:
        row = Lineup(
            id=uuid.uuid4(),
            game_id=game.id,
            map_id=map_obj.id,
            target_zone_id=zone.id,
            stand_zone_id=zone_b.id,
            side=side,
            utility_type_id=util.id,
            title=title,
            notes="",
            stand_screenshot_url="seed/stand.png",
            aim_screenshot_url="seed/aim.png",
            aim_anchor_x=0.5,
            aim_anchor_y=0.4,
            setup_seconds=8,
            status="accepted",
            **kw,
        )
        db.add(row)
        await db.flush()
        return row

    return {
        "game": game,
        "other": other,
        "map": map_obj,
        "zone_a": zone_a,
        "zone_b": zone_b,
        "smoke": await _lineup("smoke", zone_a, smoke, "side_a"),
        "flash": await _lineup("flash", zone_b, flash, "side_b"),
        "recon": await _lineup("recon", zone_a, recon, "side_a"),
        "anyside": await _lineup("anyside", zone_b, smoke, "any"),
    }


def _titles(resp) -> set[str]:
    assert resp.status_code == 200, resp.text
    return {item["title"] for item in resp.json()}


ALL = {"smoke", "flash", "recon", "anyside"}


# ---------------------------------------------------------------------------
# GET /api/lineups
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_list_no_filters_returns_every_accepted_lineup(client, world):
    assert _titles(await client.get("/api/lineups")) == ALL


@pytest.mark.asyncio
async def test_list_unknown_game_slug_is_empty_not_404(client, world):
    resp = await client.get("/api/lineups?game_slug=nope")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_list_unknown_map_slug_is_empty(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&map_slug=nope")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_list_map_slug_is_scoped_to_its_game(client, world):
    # ``shared-map`` exists in both games; the other game's copy holds no lineups.
    resp = await client.get("/api/lineups?game_slug=other-game&map_slug=shared-map")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_list_map_slug_without_game_slug_is_ignored(client, world):
    assert _titles(await client.get("/api/lineups?map_slug=shared-map")) == ALL


@pytest.mark.asyncio
async def test_list_game_and_map_slug_filter(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&map_slug=shared-map")
    assert _titles(resp) == ALL
    assert {i["map_id"] for i in resp.json()} == {str(world["map"].id)}


@pytest.mark.asyncio
async def test_list_unknown_target_zone_slug_is_empty(client, world):
    resp = await client.get(
        "/api/lineups?game_slug=slug-game&map_slug=shared-map&target_zone_slug=nope"
    )
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_list_target_zone_slug_filters(client, world):
    resp = await client.get(
        "/api/lineups?game_slug=slug-game&map_slug=shared-map&target_zone_slug=a-site"
    )
    assert _titles(resp) == {"smoke", "recon"}


@pytest.mark.asyncio
async def test_list_target_zone_slug_is_scoped_to_its_map(client, world):
    # ``o-site`` is a zone of other-game's shared-map; it does not resolve on slug-game's.
    resp = await client.get(
        "/api/lineups?game_slug=slug-game&map_slug=shared-map&target_zone_slug=o-site"
    )
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_list_target_zone_slug_without_map_slug_is_ignored(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&target_zone_slug=a-site")
    assert _titles(resp) == ALL


@pytest.mark.asyncio
async def test_list_utility_slugs_csv_with_blanks_and_spaces(client, world):
    resp = await client.get(
        "/api/lineups?game_slug=slug-game&utility_type_slugs=smoke,%20flash,,"
    )
    assert _titles(resp) == {"smoke", "flash", "anyside"}


@pytest.mark.asyncio
async def test_list_unknown_utility_slug_means_no_filter(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&utility_type_slugs=nope")
    assert _titles(resp) == ALL


@pytest.mark.asyncio
async def test_list_utility_slug_of_another_game_does_not_resolve(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&utility_type_slugs=molotov")
    assert _titles(resp) == ALL


@pytest.mark.asyncio
async def test_list_utility_slugs_without_game_slug_are_ignored(client, world):
    assert _titles(await client.get("/api/lineups?utility_type_slugs=smoke")) == ALL


@pytest.mark.asyncio
async def test_list_agent_slug_filters_through_its_utilities(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&agent_slugs=sova")
    assert _titles(resp) == {"recon"}


@pytest.mark.asyncio
async def test_list_unknown_agent_slug_means_no_filter(client, world):
    resp = await client.get("/api/lineups?game_slug=slug-game&agent_slugs=nope")
    assert _titles(resp) == ALL


@pytest.mark.asyncio
async def test_list_agent_and_utility_slugs_compose(client, world):
    resp = await client.get(
        "/api/lineups?game_slug=slug-game&agent_slugs=sova&utility_type_slugs=smoke,recon"
    )
    assert _titles(resp) == {"recon"}


@pytest.mark.asyncio
async def test_list_side_filter(client, world):
    assert _titles(await client.get("/api/lineups?side=side_b")) == {"flash", "anyside"}
    assert _titles(await client.get("/api/lineups?side=any")) == ALL


@pytest.mark.asyncio
async def test_list_empty_side_is_no_side_filter(client, world):
    # ``?side=`` is an absent filter, exactly like omitting it; it must never
    # narrow the list to the side="any" lineups.
    assert _titles(await client.get("/api/lineups?side=")) == ALL


@pytest.mark.asyncio
async def test_list_invalid_side_is_422(client, world):
    resp = await client.get("/api/lineups?side=bogus")
    assert resp.status_code == 422
    assert resp.json()["detail"] == "side must be side_a, side_b, or any"


@pytest.mark.asyncio
async def test_list_unknown_game_wins_over_invalid_side(client, world):
    # The slug lookup short-circuits to [] before side validation runs.
    resp = await client.get("/api/lineups?game_slug=nope&side=bogus")
    assert resp.status_code == 200
    assert resp.json() == []


# ---------------------------------------------------------------------------
# GET /api/games/{game}/maps/{map}/zone-density
# ---------------------------------------------------------------------------

def _density_url(game: str, map_: str, query: str = "") -> str:
    return f"/api/games/{game}/maps/{map_}/zone-density{query}"


@pytest.mark.asyncio
async def test_density_unknown_game_is_404(client, world):
    resp = await client.get(_density_url("nope", "shared-map"))
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Game not found"


@pytest.mark.asyncio
async def test_density_unknown_map_is_404(client, world):
    resp = await client.get(_density_url("slug-game", "nope"))
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Map not found"


@pytest.mark.asyncio
async def test_density_map_of_another_game_is_404(client, world):
    # ``solo-map`` belongs to slug-game only; asked under other-game it is not found.
    resp = await client.get(_density_url("other-game", "solo-map"))
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Map not found"


@pytest.mark.asyncio
async def test_density_counts_per_zone(client, world):
    resp = await client.get(_density_url("slug-game", "shared-map"))
    assert resp.status_code == 200
    assert resp.json() == {
        str(world["zone_a"].id): {"count": 2, "by_utility": {"smoke": 1, "recon": 1}},
        str(world["zone_b"].id): {"count": 2, "by_utility": {"flash": 1, "smoke": 1}},
    }


@pytest.mark.asyncio
async def test_density_utility_slugs_narrow(client, world):
    resp = await client.get(_density_url("slug-game", "shared-map", "?util=smoke,%20flash,,"))
    assert resp.status_code == 200
    assert resp.json() == {
        str(world["zone_a"].id): {"count": 1, "by_utility": {"smoke": 1}},
        str(world["zone_b"].id): {"count": 2, "by_utility": {"flash": 1, "smoke": 1}},
    }


@pytest.mark.asyncio
async def test_density_unknown_or_foreign_utility_slug_means_no_filter(client, world):
    everything = (await client.get(_density_url("slug-game", "shared-map"))).json()
    for query in ("?util=nope", "?util=molotov", "?util=,"):
        resp = await client.get(_density_url("slug-game", "shared-map", query))
        assert resp.status_code == 200
        assert resp.json() == everything


@pytest.mark.asyncio
async def test_density_side_filter_and_invalid_side(client, world):
    resp = await client.get(_density_url("slug-game", "shared-map", "?side=side_b"))
    assert resp.json() == {
        str(world["zone_b"].id): {"count": 2, "by_utility": {"flash": 1, "smoke": 1}},
    }
    bad = await client.get(_density_url("slug-game", "shared-map", "?side=bogus"))
    assert bad.status_code == 422
    assert bad.json()["detail"] == "side must be side_a, side_b, or any"


@pytest.mark.asyncio
async def test_density_empty_side_is_no_side_filter(client, world):
    everything = (await client.get(_density_url("slug-game", "shared-map"))).json()
    resp = await client.get(_density_url("slug-game", "shared-map", "?side="))
    assert resp.status_code == 200
    assert resp.json() == everything


# ---------------------------------------------------------------------------
# GET /api/lineups/pending
# ---------------------------------------------------------------------------

@pytest_asyncio.fixture
async def pending(db: AsyncSession, world: dict) -> dict:
    rows = {}
    for key, game in (("mine", world["game"]), ("theirs", world["other"])):
        row = Lineup(
            id=uuid.uuid4(), game_id=game.id, title=f"pending-{key}", status="pending_review"
        )
        db.add(row)
        rows[key] = row
    await db.flush()
    return rows


def _pending_titles(resp) -> set[str]:
    assert resp.status_code == 200, resp.text
    return {item["title"] for item in resp.json()["items"]}


@pytest.mark.asyncio
async def test_pending_game_slug_filters(auth_client, pending):
    resp = await auth_client.get("/api/lineups/pending?game_slug=other-game")
    assert _pending_titles(resp) == {"pending-theirs"}
    assert resp.json()["total"] == 1


@pytest.mark.asyncio
async def test_pending_unknown_game_slug_means_no_filter(auth_client, pending):
    resp = await auth_client.get("/api/lineups/pending?game_slug=nope")
    assert _pending_titles(resp) == {"pending-mine", "pending-theirs"}
    assert resp.json()["total"] == 2


@pytest.mark.asyncio
async def test_pending_without_game_slug_returns_all(auth_client, pending):
    resp = await auth_client.get("/api/lineups/pending")
    assert _pending_titles(resp) == {"pending-mine", "pending-theirs"}


@pytest.mark.asyncio
async def test_pending_requires_auth(client, pending):
    assert (await client.get("/api/lineups/pending?game_slug=slug-game")).status_code == 401


@pytest.mark.asyncio
async def test_pending_list_returns_the_classifier_codes(auth_client, db, pending):
    codes = ["map_hint_override", "unresolved_slug:target_zone:x"]
    pending["mine"].classification_error_codes = codes
    await db.flush()

    resp = await auth_client.get("/api/lineups/pending")
    by_title = {item["title"]: item for item in resp.json()["items"]}

    assert by_title["pending-mine"]["classification_error_codes"] == codes
    assert by_title["pending-theirs"]["classification_error_codes"] == []

import type { GameMap } from "@mygamingassistant/api-client/types/game";
import type { PackageFilters } from "../src/types/PackageFilters";
import { knownPackageFilters, NO_PACKAGE_FILTERS, parsePackageParams, toggleSide, toPackageParams } from "../src/utils/packageFilters";
import { CS2, GAMES, MAPS, MIRAGE, VALORANT, WOW } from "../test-support/gameFixtures";

const UNKNOWN_ID = "00000000-0000-4000-8000-0000000000ff";
const PICKED: PackageFilters = { gameId: CS2.id, mapId: MIRAGE.id, side: "side_a" };

describe("parsePackageParams", () => {
  it("reads a game, map and side from the address", () => {
    expect(parsePackageParams({ game: CS2.id, map: MIRAGE.id, side: "side_a" })).toEqual(PICKED);
  });

  it("drops everything when the game isn't an id, since the map and side belong to a game", () => {
    expect(parsePackageParams({ game: "cs2", map: MIRAGE.id, side: "side_a" })).toEqual(NO_PACKAGE_FILTERS);
    expect(parsePackageParams({ map: MIRAGE.id, side: "side_b" })).toEqual(NO_PACKAGE_FILTERS);
  });

  it("drops a map that isn't an id, and a side that isn't one", () => {
    expect(parsePackageParams({ game: CS2.id, map: "mirage", side: "left" })).toEqual({ gameId: CS2.id, mapId: "", side: "" });
  });

  it("takes the first of a repeated param", () => {
    expect(parsePackageParams({ game: [CS2.id, VALORANT.id], map: [MIRAGE.id], side: ["any", "side_a"] })).toEqual({ gameId: CS2.id, mapId: MIRAGE.id, side: "any" });
  });

  it("keeps the filters before the games and maps have loaded, since it can't know yet", () => {
    expect(knownPackageFilters(PICKED, undefined, undefined)).toEqual(PICKED);
    expect(knownPackageFilters(PICKED, GAMES, undefined)).toEqual(PICKED);
  });
});

describe("knownPackageFilters", () => {
  it("drops every filter when the game is unknown once the games have loaded", () => {
    expect(knownPackageFilters({ ...PICKED, gameId: UNKNOWN_ID }, GAMES, undefined)).toEqual(NO_PACKAGE_FILTERS);
  });

  it("drops every filter when the game is the companion game, which has no packages", () => {
    const lineupGames = GAMES.filter((game) => game.kind !== "companion");
    expect(knownPackageFilters({ ...PICKED, gameId: WOW.id }, lineupGames, undefined)).toEqual(NO_PACKAGE_FILTERS);
  });

  it("drops only the map when it isn't one of the game's maps once they have loaded", () => {
    const maps: GameMap[] = MAPS;
    expect(knownPackageFilters({ ...PICKED, mapId: UNKNOWN_ID }, GAMES, maps)).toEqual({ gameId: CS2.id, mapId: "", side: "side_a" });
  });

  it("keeps a game and map that exist", () => {
    expect(knownPackageFilters(PICKED, GAMES, MAPS)).toEqual(PICKED);
  });
});

describe("toggleSide", () => {
  it("picks a side, and clears it when picked again", () => {
    expect(toggleSide(NO_PACKAGE_FILTERS, "side_b").side).toBe("side_b");
    expect(toggleSide(PICKED, "side_a").side).toBe("");
  });

  it("ignores a value that isn't a side", () => {
    expect(toggleSide(PICKED, "left").side).toBe("");
  });
});

describe("toPackageParams", () => {
  it("leaves a filter that is off undefined, which removes it from the address", () => {
    expect(toPackageParams(NO_PACKAGE_FILTERS)).toEqual({ game: undefined, map: undefined, side: undefined });
    expect(toPackageParams(PICKED)).toEqual({ game: CS2.id, map: MIRAGE.id, side: "side_a" });
  });
});

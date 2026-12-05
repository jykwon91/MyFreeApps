import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMPANION_GAMES } from "../constants/companionGames";
import { isCompanionSlug } from "../utils/isCompanionSlug";
import { isLineupGame } from "../utils/isLineupGame";

describe("isLineupGame", () => {
  it("is false for a companion game and true for a lineup game", () => {
    expect(isLineupGame({ kind: "companion" })).toBe(false);
    expect(isLineupGame({ kind: "lineups" })).toBe(true);
  });
});

describe("isCompanionSlug", () => {
  it("trusts the loaded game over the slug", () => {
    expect(isCompanionSlug("cs2", { kind: "companion" })).toBe(true);
    expect(isCompanionSlug("wow-forever", { kind: "lineups" })).toBe(false);
  });

  it("falls back to the registry before the games list has loaded", () => {
    expect(isCompanionSlug("wow-forever", undefined)).toBe(true);
    expect(isCompanionSlug("cs2", undefined)).toBe(false);
    expect(isCompanionSlug("toString", undefined)).toBe(false);
  });
});

describe("COMPANION_GAMES", () => {
  it("names each game as the backend's games list does", () => {
    const fixture = new URL("../../../backend/app/fixtures/games.json", import.meta.url);
    const games = JSON.parse(readFileSync(fixture, "utf8")) as { slug: string; name: string; kind: string }[];
    const companions = games.filter((game) => game.kind === "companion").map(({ slug, name }) => ({ slug, name }));
    expect(Object.values(COMPANION_GAMES).map(({ slug, name }) => ({ slug, name }))).toEqual(companions);
  });
});

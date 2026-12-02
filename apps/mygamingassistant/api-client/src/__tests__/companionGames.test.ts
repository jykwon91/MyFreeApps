import { describe, expect, it } from "vitest";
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

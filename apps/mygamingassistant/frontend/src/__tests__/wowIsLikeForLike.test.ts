import { describe, expect, it } from "vitest";
import { isLikeForLike } from "@mygamingassistant/api-client/wow/lib/guild/isLikeForLike";

const SHIELD = { slot: "off_hand", itemType: "Shield" } as const;
const OFF_HAND_DAGGER = { slot: "one_hand", itemType: "Dagger" } as const;
const HELD = { slot: "held_in_off_hand", itemType: null } as const;
const TWO_HANDER = { slot: "two_hand", itemType: "Sword" } as const;
const MAIN_HAND_SWORD = { slot: "main_hand", itemType: "Sword" } as const;
const CHEST = { slot: "chest", itemType: "Plate" } as const;

describe("isLikeForLike", () => {
  it("accepts the same kind of hand item", () => {
    expect(isLikeForLike(SHIELD, SHIELD)).toBe(true);
    expect(isLikeForLike(HELD, HELD)).toBe(true);
    expect(isLikeForLike(OFF_HAND_DAGGER, MAIN_HAND_SWORD)).toBe(true);
    expect(isLikeForLike(TWO_HANDER, TWO_HANDER)).toBe(true);
  });

  it("treats an off_hand slot item that is not a shield as a one-hand weapon", () => {
    expect(isLikeForLike({ slot: "off_hand", itemType: "Dagger" }, OFF_HAND_DAGGER)).toBe(true);
  });

  it("rejects every cross-kind swap", () => {
    expect(isLikeForLike(SHIELD, OFF_HAND_DAGGER)).toBe(false);
    expect(isLikeForLike(SHIELD, HELD)).toBe(false);
    expect(isLikeForLike(HELD, OFF_HAND_DAGGER)).toBe(false);
    expect(isLikeForLike(TWO_HANDER, MAIN_HAND_SWORD)).toBe(false);
    expect(isLikeForLike(MAIN_HAND_SWORD, TWO_HANDER)).toBe(false);
  });

  it("is true between non-hand items", () => {
    expect(isLikeForLike(CHEST, CHEST)).toBe(true);
  });
});

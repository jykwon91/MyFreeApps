/** Nothing is suggested for a hand that what's held closes: a two-hander's off hand, or a shield's place. */
import { describe, expect, it } from "vitest";
import { pickTargets } from "../wow/lib/preBis/pickTargets";
import { noBetterThanWorn, upgradeFrom, usableGroup } from "../wow/lib/advisor/wornGear";
import { advisorInput, clientItem, wornItem } from "./support/advisorFixtures";
import type { AdvisorInput } from "../wow/types/advisor/advisorInput";
import type { ClientItem } from "../wow/types/clientItem";

const MACE = clientItem(10, "Worn Mace", { slot: "one_hand", itemType: "Mace" });
const SHIELD = clientItem(11, "Worn Shield", { slot: "off_hand", itemType: "Shield" });
const SWORD = clientItem(20, "New Sword", { slot: "one_hand", itemType: "Sword" });
const OFF_HAND_SWORD = clientItem(21, "New Left Sword", { slot: "off_hand", itemType: "Sword" });
const NEW_SHIELD = clientItem(22, "New Shield", { slot: "off_hand", itemType: "Shield" });
const ORB = clientItem(23, "New Orb", { slot: "held_in_off_hand" });

const SCORES: Record<number, number> = { 10: 100, 11: 10, 20: 50, 21: 50, 22: 50, 23: 50 };

const SWORD_AND_BOARD = [
  wornItem("MAIN_HAND", MACE.id, { inventory_type: "WEAPON" }),
  wornItem("OFF_HAND", SHIELD.id, { inventory_type: "SHIELD" }),
];

function warrior(worn = SWORD_AND_BOARD, known: readonly ClientItem[] = [MACE, SHIELD]): AdvisorInput {
  const base = advisorInput({ worn });
  const items = [...known, SWORD, OFF_HAND_SWORD, NEW_SHIELD, ORB];
  return {
    ...base,
    settings: { ...base.settings, classId: "warrior" },
    items: new Map(items.map((i) => [i.id, i])),
    itemList: items,
    score: (item) => SCORES[item.id] ?? 0,
  };
}

function withOffHandPick(input: AdvisorInput, item: ClientItem): AdvisorInput {
  input.plan.slots = [{ label: "Off hand", pick: { ranked: { item, score: SCORES[item.id] }, ways: [] }, fallback: null }] as never;
  return input;
}

describe("a two-hander that isn't in our item data", () => {
  const input = warrior([wornItem("MAIN_HAND", 999, { inventory_type: "TWOHWEAPON" })], []);

  it("still fills both hands: no off hand is offered", () => {
    for (const item of [NEW_SHIELD, ORB, OFF_HAND_SWORD]) {
      expect(upgradeFrom(input, item, new Set()), item.name).toBeNull();
      expect(usableGroup(input, item), item.name).toBeNull();
    }
    expect(pickTargets(withOffHandPick(input, NEW_SHIELD))).toEqual([]);
  });
});

describe("a shield", () => {
  it("is never swapped for a weapon", () => {
    for (const item of [SWORD, OFF_HAND_SWORD]) {
      expect(upgradeFrom(warrior(), item, new Set()), item.name).toBeNull();
    }
    expect(usableGroup(warrior(), OFF_HAND_SWORD)).toBeNull();
    expect(noBetterThanWorn(warrior(), OFF_HAND_SWORD)).toBe(true);
    expect(pickTargets(withOffHandPick(warrior(), SWORD))).toEqual([]);
  });

  it("still lets a better one-hander go in the main hand", () => {
    const input = warrior();
    const better = { ...input, score: (item: ClientItem) => (item.id === SWORD.id ? 200 : (SCORES[item.id] ?? 0)) };
    expect(upgradeFrom(better, SWORD, new Set())?.over.slot).toBe("MAIN_HAND");
    expect(noBetterThanWorn(input, SWORD)).toBe(true);
  });

  it("is still swapped for a better shield", () => {
    expect(upgradeFrom(warrior(), NEW_SHIELD, new Set())?.over.slot).toBe("OFF_HAND");
    expect(pickTargets(withOffHandPick(warrior(), NEW_SHIELD))).toHaveLength(1);
  });
});

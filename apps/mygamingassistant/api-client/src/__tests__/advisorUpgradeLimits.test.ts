/** The advisor calls nothing better than a weapon with unlisted numbers, and offers nothing that needs a profession they lack. */
import { describe, expect, it } from "vitest";
import { replacesFor } from "../wow/lib/advisor/replacesFor";
import { noBetterThanWorn, upgradeFrom, upgradePlanIds, wornPiece } from "../wow/lib/advisor/wornGear";
import { pickTargets } from "../wow/lib/preBis/pickTargets";
import { advisorInput, clientItem, wornItem } from "./support/advisorFixtures";
import type { AdvisorInput } from "../wow/types/advisor/advisorInput";
import type { GearItemFacts } from "../wow/types/gearItemFacts";

const neck = clientItem(2, "Better Neck");

function needing(requires: GearItemFacts["requires"], input: AdvisorInput = advisorInput()): AdvisorInput {
  input.gear = { ...input.gear, facts: new Map([[neck.id, { requires } as GearItemFacts]]) };
  input.plan.slots = [{ label: "Neck", pick: { ranked: { item: neck, score: 30 }, ways: [] }, fallback: null }] as never;
  return input;
}

describe("a worn weapon whose damage the game files leave out", () => {
  const hammer = clientItem(1, "Unlisted Dagger", { slot: "main_hand", itemType: "Dagger", damageUnknown: true });

  function holding(dpsWeight: number): AdvisorInput {
    const input = advisorInput({ worn: [wornItem("MAIN_HAND", 1)] });
    input.items = new Map([[1, hammer]]);
    input.weights = { ...input.weights, meleeWeaponDps: dpsWeight };
    return input;
  }

  it("isn't scored by weights that count damage, so nothing is compared with it", () => {
    const input = holding(2);
    const over = wornPiece(input, "MAIN_HAND");
    expect(over.score).toBeNull();
    const sword = clientItem(2, "Sword", { slot: "main_hand" });
    expect(upgradeFrom(input, sword, new Set([2]))).toBeNull();
    expect(replacesFor(input, sword, over, "Main hand").changes).toBeNull();
  });

  it("is scored by weights that don't count damage", () => {
    expect(wornPiece(holding(0), "MAIN_HAND").score).not.toBeNull();
  });

  it("is never the reason to call an unlisted weapon no better", () => {
    const input = holding(2);
    input.items = new Map([[1, { ...hammer, damageUnknown: false }]]);
    input.score = () => 10;
    expect(noBetterThanWorn(input, { ...hammer, id: 3, damageUnknown: false })).toBe(true);
    expect(noBetterThanWorn(input, { ...hammer, id: 3 })).toBe(false);
  });
});

describe("an item that needs a profession", () => {
  it("isn't a put-it-on, a gear to get or a plan item without the profession", () => {
    const input = needing({ skill: "Engineering", rank: 100 });
    expect(upgradeFrom(input, neck, new Set([2]))).toBeNull();
    expect(pickTargets(input)).toEqual([]);
    expect([...upgradePlanIds(input)]).toEqual([]);
  });

  it("is still a goal with the profession, but not a put-it-on until the skill is there", () => {
    const input = needing({ skill: "Herbalism", rank: 75 });
    expect(upgradeFrom(input, neck, new Set([2]))).toBeNull();
    expect(pickTargets(input).map((t) => t.pick.ranked.item.id)).toEqual([2]);
    expect(upgradeFrom(needing({ skill: "Herbalism", rank: 70 }), neck, new Set([2]))).not.toBeNull();
  });

  it("is offered with what it needs when professions aren't known", () => {
    const input = needing({ skill: "Engineering", rank: 100 });
    input.character = { ...input.character, professions: null };
    const { over } = upgradeFrom(input, neck, new Set([2]))!;
    expect(replacesFor(input, neck, over, "Neck").warnings).toContain("Needs Engineering 100 to equip.");
  });
});

import { describe, expect, it } from "vitest";
import { chanceText } from "../wow/lib/dungeons/describeDungeon";
import { instanceDropText } from "../wow/lib/itemPages/describeItem";
import { INSTANCE_MOB_KIND } from "../wow/types/itemPages/instanceMobKind";
import type { InstanceDrop } from "../wow/types/itemPages/instanceDrop";

function drop(chance: number): InstanceDrop {
  return {
    name: "Miner Johnson",
    minLevel: 19,
    maxLevel: 19,
    chance,
    kind: INSTANCE_MOB_KIND.boss,
    instance: { id: 36, name: "The Deadmines", kind: "dungeon", maxLevel: 24, requiredLevel: 10, entrance: null },
  };
}

describe("instanceDropText", () => {
  it.each([49.2, 20, 0.7])("ends with the same chance text a boss-loot row shows for %s", (chance) => {
    expect(instanceDropText(drop(chance))).toBe(`Miner Johnson · boss, level 19 · ${chanceText(chance)}`);
  });

  it("shows a whole percent without a decimal", () => {
    expect(instanceDropText(drop(20))).toMatch(/ · 20%$/);
  });

  it("keeps one decimal on a fractional percent", () => {
    expect(instanceDropText(drop(33.3))).toMatch(/ · 33\.3%$/);
  });
});

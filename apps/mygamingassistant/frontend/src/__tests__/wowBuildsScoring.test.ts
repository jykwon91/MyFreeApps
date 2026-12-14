import { describe, expect, it } from "vitest";
import { groupPlaces } from "@mygamingassistant/api-client/wow/lib/builds/groupPlaces";
import { parseSearchStat } from "@mygamingassistant/api-client/wow/lib/builds/parseSearchStat";
import { playstyleFor, playstylesFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import { playstyleScorer } from "@mygamingassistant/api-client/wow/lib/builds/playstyleScorer";
import { shoppingList } from "@mygamingassistant/api-client/wow/lib/builds/shoppingList";
import { statSearchWeights } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import { DEFAULT_GEAR_SETTINGS } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import type { PlacedPick } from "@mygamingassistant/api-client/wow/types/builds/placedPick";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";

function item(stats: ClientItem["stats"], armor: number | null = null): ClientItem {
  return {
    id: 1, name: "Test", quality: "rare", slot: "chest", itemType: "Cloth", itemLevel: 60, requiredLevel: 60,
    armor, weapon: null, stats, classes: null, damageUnknown: false, otherEffects: 0, spellPowerUnknown: false, randomSuffix: false,
  };
}

const score = (id: Parameters<typeof playstyleScorer>[0], it_: ClientItem, stat = parseSearchStat(null)) =>
  playstyleScorer(id, DEFAULT_GEAR_SETTINGS, false, stat)(it_, "test");

describe("playstyle scoring", () => {
  it("tankiest ranks Stamina over spell damage, and the reverse for the spec", () => {
    const sturdy = item({ stamina: 20 });
    const hitter = item({ spell_power: 25 });
    expect(score("survive", sturdy)).toBeGreaterThan(score("survive", hitter));
    expect(score("spec", hitter)).toBeGreaterThan(score("spec", sturdy));
  });

  it("tankiest values 15 health as one Stamina (Forever's December 1 hotfix, was 10)", () => {
    expect(score("survive", item({ health: 150 }))).toBeCloseTo(score("survive", item({ stamina: 10 })));
    expect(score("survive", item({ health: 150 }))).toBeCloseTo(10);
  });

  it("tankiest counts armor and never scores a damage item zero", () => {
    expect(score("survive", item({}, 100))).toBeCloseTo(5);
    expect(score("survive", item({ spell_power: 25 }))).toBeGreaterThan(0);
  });

  it("by stat counts only that stat and the stats that give it", () => {
    const both = item({ spell_power: 10, shadow_spell_damage: 5, stamina: 40 });
    expect(score("stat", both, "shadow_spell_damage")).toBe(15);
    expect(score("stat", both, "stamina")).toBe(40);
    expect(score("stat", item({}, 70), "armor")).toBe(70);
    expect(statSearchWeights("fire_resistance").stats).toEqual({ fire_resistance: 1, all_resistance: 1 });
  });

  it("offers Warlock-only playstyles to Warlocks only", () => {
    expect(playstylesFor("warlock").map((p) => p.id)).toEqual(["survive", "spec", "drain", "pvp", "stat"]);
    expect(playstylesFor("mage").map((p) => p.id)).toEqual(["survive", "spec", "stat"]);
    expect(playstyleFor("mage", "drain").id).toBe("survive");
    expect(playstyleFor("warlock", "drain").id).toBe("drain");
  });

  it("falls back to Stamina for an unknown stat", () => {
    expect(parseSearchStat("nonsense")).toBe("stamina");
    expect(parseSearchStat("armor")).toBe("armor");
  });

  it("lists the best item you can get, and says what it passed over", () => {
    const choice = (id: number, kind: PlacedPick["where"]["kind"]) => ({
      item: { ...item({}), id, name: `Item ${id}` }, where: { kind, place: "", detail: "" }, needs: [],
    });
    const picks = shoppingList([
      { slotLabel: "Head", wanted: 1, choices: [choice(1, "unknown"), choice(2, "dungeon")] },
      { slotLabel: "Rings", wanted: 2, choices: [choice(3, "quest"), choice(4, "raid"), choice(5, "vendor")] },
      { slotLabel: "Neck", wanted: 1, choices: [choice(6, "unknown"), choice(7, "unknown")] },
      { slotLabel: "Off hand", wanted: 1, choices: [choice(2, "dungeon"), choice(8, "crafted")] },
    ]);
    expect(picks.map((p) => [p.item.id, p.passedOver?.name ?? null])).toEqual([[2, "Item 1"], [3, null], [5, "Item 4"], [6, null], [8, null]]);
    expect(picks[2].passedOver?.why).toBe("raid");
  });

  it("groups picks into trips, dungeons first and the fullest place first", () => {
    const pick = (id: number, kind: PlacedPick["where"]["kind"], place: string): PlacedPick => ({
      slotLabel: "Head", item: { ...item({}), id }, where: { kind, place, detail: "" }, needs: [], passedOver: null,
    });
    const groups = groupPlaces([pick(1, "vendor", "Stormwind"), pick(2, "dungeon", "Stratholme"), pick(3, "dungeon", "Scholomance"), pick(4, "dungeon", "Scholomance")]);
    expect(groups.map((g) => [g.place, g.picks.length])).toEqual([["Scholomance", 2], ["Stratholme", 1], ["Stormwind", 1]]);
  });
});

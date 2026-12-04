/** The farm page's logic: reading the drop data, what each material of a recipe needs, and the one-line answer. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import itemCategoriesJson from "@mygamingassistant/api-client/wow/data/items/itemCategories.json";
import { decodeItemCategories } from "@mygamingassistant/api-client/wow/lib/auctionHouse/decodeItemCategories";
import { buildFarmPlan } from "@mygamingassistant/api-client/wow/lib/farm/buildFarmPlan";
import { createFarmLookup } from "@mygamingassistant/api-client/wow/lib/farm/createFarmLookup";
import { farmMapLink } from "@mygamingassistant/api-client/wow/lib/farm/farmMapLink";
import { farmRowNote, killsFor, oddsText, otherCountsText } from "@mygamingassistant/api-client/wow/lib/farm/farmRowNotes";
import { farmMethod, farmVerdict } from "@mygamingassistant/api-client/wow/lib/farm/farmVerdict";
import { loadFarmData } from "@mygamingassistant/api-client/wow/lib/farm/loadFarmData";
import { farmHref } from "@mygamingassistant/api-client/wow/lib/recipes/farmHref";
import type { ItemCategoriesFile } from "@mygamingassistant/api-client/wow/types/auctionHouse/itemCategoriesFile";
import type { FarmData } from "@mygamingassistant/api-client/wow/types/farm/farmData";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import type { FarmMob } from "@mygamingassistant/api-client/wow/types/farm/farmMob";

const loadItemCategories = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/lib/itemCategoriesLoader", () => ({ loadItemCategories }));

const PLACE = { faction: "A", zoneId: null, level: null } as const;

let data: FarmData;

beforeAll(async () => {
  loadItemCategories.mockResolvedValue(decodeItemCategories(itemCategoriesJson as unknown as ItemCategoriesFile));
  data = await loadFarmData();
}, 60000);

function plan(name: string): FarmMaterial[] {
  const entry = data.entries.find((e) => e.name === name);
  if (!entry) throw new Error(`no recipe ${name}`);
  return buildFarmPlan({ entry, data, faction: "A" });
}

function named(materials: FarmMaterial[], name: string): FarmMaterial {
  const found = materials.find((m) => m.name === name);
  if (!found) throw new Error(`no material ${name}`);
  return found;
}

describe("reading the drop data", () => {
  it("decodes ranked mobs, leaves missing parts empty and treats an unknown kind as not farmable", () => {
    const lookup = createFarmLookup({
      source: "test",
      zones: { "1": "Felwood" },
      continents: { "1": "Kalimdor" },
      items: {
        "5": {
          mobs: [["Imp", 50, 51, 12.5, 1, "Jaedenar", 36.9, 53.8, "", 9]],
          others: [["Odd", 1, 1, 90, 1, "", 1, 2, "something-new", 1]],
          otherCounts: { elite: 1 },
        },
      },
    });
    const drop = lookup.drop(5);
    expect(drop?.mobs[0]).toMatchObject({ name: "Imp", chance: 12.5, spawns: 9, kind: "", spot: { zoneName: "Felwood", subzone: "Jaedenar", x: 36.9 } });
    expect(drop?.others[0]).toMatchObject({ kind: "scripted", name: "Odd" });
    expect(drop).toMatchObject({ lower: 0, outlier: false, unplaced: 0, instance: [], instanceMore: 0, world: null });
    expect(lookup.drop(6)).toBeNull();
    expect(lookup.continent(1)).toBe("Kalimdor");
    expect(lookup.continent(2)).toBe("");
  });
});

describe("a recipe's farm plan", () => {
  it("lists Robe of the Void's materials in order, each crafted one followed by what goes into it", () => {
    const materials = plan("Robe of the Void");
    expect(materials.map((m) => [m.name, m.need])).toEqual([
      ["Bolt of Runecloth", 12],
      ["Runecloth", 60],
      ["Demonic Rune", 20],
      ["Felcloth", 40],
      ["Essence of Fire", 8],
      ["Essence of Undeath", 8],
      ["Rune Thread", 2],
      ["Viridian Dye", 10],
      ["Stranglevine", 20],
      ["Crystal Vial", 10],
    ]);
    expect(materials.map((m) => farmMethod(m, "A"))).toEqual(["make", "drops", "drops", "drops", "drops", "drops", "buy", "make", "unknown", "buy"]);
    expect(named(materials, "Runecloth")).toMatchObject({ direct: false, neededFor: ["Bolt of Runecloth"] });
    // A transmute is named, never broken down.
    expect(named(materials, "Essence of Fire")).toMatchObject({ expanded: false, craft: { recipe: "Transmute: Air to Fire" } });
  });

  it("ranks the open-world mobs by drop chance and says the answer in a line", () => {
    const materials = plan("Robe of the Void");
    for (const name of ["Runecloth", "Demonic Rune", "Felcloth", "Essence of Fire", "Essence of Undeath"]) {
      const chances = named(materials, name).drop?.mobs.map((m) => m.chance) ?? [];
      expect(chances.length, name).toBeGreaterThan(0);
      expect(chances, name).toEqual([...chances].sort((a, b) => b - a));
    }
    expect(farmVerdict(named(materials, "Demonic Rune"), PLACE)).toMatch(/^Best drop chance: .+, [\d.]+% in .+\.$/);
    expect(farmVerdict(named(materials, "Rune Thread"), PLACE)).toMatch(/^Buy it, no farming needed\./);
    expect(farmVerdict(named(materials, "Bolt of Runecloth"), PLACE)).toBe("You make it yourself: farm what goes into it.");
    expect(farmVerdict(named(materials, "Viridian Dye"), PLACE)).toBe("It's crafted: farm what goes into it.");
    expect(farmVerdict(named(materials, "Stranglevine"), PLACE)).toMatch(/isn't known yet|isn't in the Classic data/);
  });

  it("sends ore bars down to the ore, which is gathered", () => {
    const materials = plan("Rough Copper Vest");
    expect(farmMethod(named(materials, "Copper Bar"), "A")).toBe("make");
    expect(farmVerdict(named(materials, "Copper Ore"), PLACE)).toBe("Gather it: Mining (skill 1).");
  });

  it("doesn't pass a chest off as the only way when that's all the data has", () => {
    const crystal = named(plan("Lionheart Helm"), "Arcane Crystal");
    expect(farmVerdict(crystal, PLACE)).toContain("That's the only source in the data, so there may be easier ones.");
  });

  it("adds up a material needed twice and gives it one section", () => {
    const materials = plan("Arcanite Dragonling");
    const ids = materials.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(named(materials, "Mithril Bar").neededFor.length).toBeGreaterThan(1);
  });

  it("ends for every recipe", () => {
    for (const entry of data.entries) expect(buildFarmPlan({ entry, data, faction: "H" }).length, entry.key).toBeLessThan(60);
  });
});

describe("amounts through crafted materials", () => {
  /** A smithing recipe over hand-made smelts; item ids stand for names. */
  function amounts(reagents: [number, number][], smelts: [number, number, [number, number][]][]) {
    const named = ([id, count]: [number, number]) => ({ id, name: `I${id}`, count });
    const recipes = smelts.map(([made, count, from]) => ({ name: `Make I${made}`, yellow: 1, creates: { id: made, count }, reagents: from.map(named) }));
    const nowhere = { ...data.foodSources.reagent(0) };
    const sources = { ...data.foodSources, reagent: () => nowhere };
    const input = {
      entry: { ...data.entries.find((e) => e.profession === "blacksmithing")!, reagents: reagents.map(named) },
      data: {
        crafting: new Map([["blacksmithing", { file: { recipes, smelting: [], makers: {}, madeBy: {} }, sources }]]),
        foodSources: sources,
        farm: { drop: () => null, continent: () => "" },
      } as unknown as FarmData,
      faction: "A" as const,
    };
    return buildFarmPlan(input);
  }
  const needs = (materials: FarmMaterial[]) => Object.fromEntries(materials.map((m) => [m.id, m.need]));

  it("rounds the number of crafts up once for a material two things need", () => {
    // I1 is made two at a time: one for the recipe and one for I2 take a single craft.
    const materials = amounts([[1, 1], [2, 1]], [[2, 1, [[1, 1]]], [1, 2, [[3, 1]]]]);
    expect(needs(materials)).toEqual({ 1: 2, 2: 1, 3: 1 });
  });

  it("passes the whole amount down when a material is first reached too deep to break down", () => {
    const chain: [number, number, [number, number][]][] = [
      [1, 1, [[2, 1]]],
      [2, 1, [[3, 1]]],
      [3, 1, [[4, 1]]],
      [4, 1, [[5, 2]]],
    ];
    expect(needs(amounts([[1, 1], [4, 3]], chain))).toEqual({ 1: 1, 2: 1, 3: 1, 4: 4, 5: 8 });
  });

  it("stops at two materials made from each other, however they're reached", () => {
    const materials = amounts([[1, 1], [2, 1]], [[1, 1, [[2, 1]]], [2, 1, [[1, 1]]]]);
    expect(needs(materials)).toEqual({ 1: 1, 2: 2 });
    expect(materials.map((m) => [m.expanded, m.loop])).toEqual([[true, false], [false, true]]);
  });
});

describe("the one-line answer's catches", () => {
  const demonicRune = () => named(plan("Robe of the Void"), "Demonic Rune");

  it("names a mob the player can farm when only those are shown", () => {
    expect(farmVerdict(demonicRune(), { ...PLACE, level: 10 }, true)).toBe("None of the mobs that drop it can be farmed at level 10 yet.");
    expect(farmVerdict(demonicRune(), { ...PLACE, level: 10 })).toMatch(/^Best drop chance:/);
  });

  it("says an outlier hasn't been checked", () => {
    const undeath = named(plan("Robe of the Void"), "Essence of Undeath");
    expect(farmVerdict(undeath, PLACE)).toMatch(/\(not checked in game\)\.$/);
  });

  it("puts a real way ahead of a drop too rare to farm", () => {
    const rune = demonicRune();
    const rare = { ...rune, drop: { ...rune.drop!, mobs: [{ ...rune.drop!.mobs[0]!, chance: 0.3 }] } };
    expect(farmVerdict(rare, PLACE)).toBe("No mob is worth farming for it: the best drops it 0.3% of the time.");
    const fished = { ...rare, sources: { ...rare.sources, vendors: [], quests: [], fishing: ["Felwood"] } };
    expect(farmVerdict(fished, PLACE)).toBe("Fishing.");
  });
});

describe("a mob row's words", () => {
  const mob: FarmMob = { name: "Imp", minLevel: 55, maxLevel: 56, chance: 7.7, spawns: 12, kind: "", spot: null };

  it("says the odds, the spawns, the continent and a level that's too high", () => {
    expect(oddsText(7.7)).toBe("about 1 in 13 kills");
    expect(oddsText(85.3)).toBe("most kills");
    expect(killsFor(20, 7.7)).toBe(260);
    expect(farmRowNote(mob, "Kalimdor", null)).toBe("about 1 in 13 kills · about 12 spawns · Kalimdor");
    expect(farmRowNote({ ...mob, kind: "elite", spawns: 1 }, "", 20)).toBe("about 1 in 13 kills · 1 spawn · Elite · Too high for level 20");
    expect(otherCountsText({ elite: 3, town: 1 })).toBe("3 elite, 1 town");
  });
});

describe("the links", () => {
  it("pins the best zone's rows on the World Map", () => {
    const spot = { zoneId: 361, zoneName: "Felwood", subzone: "", x: 36.9, y: 53.8, territory: null };
    const mobs: FarmMob[] = [
      { name: "A", minLevel: 1, maxLevel: 1, chance: 9, spawns: 5, kind: "", spot },
      { name: "B", minLevel: 1, maxLevel: 1, chance: 8, spawns: 5, kind: "", spot: { ...spot, zoneId: 16 } },
      { name: "C", minLevel: 1, maxLevel: 1, chance: 7, spawns: 5, kind: "", spot: { ...spot, x: 40 } },
    ];
    const link = farmMapLink(12662, mobs);
    expect(link).toMatchObject({ zoneName: "Felwood", pins: 2 });
    expect(link?.href).toContain("/wow-forever/map?m=361#");
    expect(farmMapLink(12662, [])).toBeNull();
  });

  it("names the recipe in the farm page's address", () => {
    expect(farmHref({ key: "tailoring:18458" })).toBe("/wow-forever/recipes/farm?r=tailoring%3A18458");
  });
});

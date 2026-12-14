import { describe, expect, it } from "vitest";
import { ENCHANT_PICKS } from "@mygamingassistant/api-client/wow/data/preBis/preBisEnchants";
import enchanting from "@mygamingassistant/api-client/wow/data/professions/crafting/enchanting.json";
import { chanceText } from "@mygamingassistant/api-client/wow/lib/preBis/chanceText";
import { formulaOf } from "@mygamingassistant/api-client/wow/lib/preBis/formulaOf";
import { isPreRaidWay, itemWays, leftOutReason } from "@mygamingassistant/api-client/wow/lib/preBis/itemWays";
import { preBisQuestStep } from "@mygamingassistant/api-client/wow/lib/preBis/preBisQuestSteps";
import { preBisRewardClashes } from "@mygamingassistant/api-client/wow/lib/preBis/preBisRewardClashes";
import { preBisEnchantSlots } from "@mygamingassistant/api-client/wow/lib/preBis/preBisEnchantSlots";
import { preBisPlanView } from "@mygamingassistant/api-client/wow/lib/preBis/preBisPlanView";
import { preBisRoute, type PlacedStop } from "@mygamingassistant/api-client/wow/lib/preBis/preBisRoute";
import { preBisRuns } from "@mygamingassistant/api-client/wow/lib/preBis/preBisRuns";
import { preBisSlots } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSlots";
import { questProof } from "@mygamingassistant/api-client/wow/lib/preBis/questProof";
import type { ForeverQuestSources } from "@mygamingassistant/api-client/wow/types/preBis/foreverQuestSources";
import type { ItemPageSources } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageSources";
import type { InstanceInfo } from "@mygamingassistant/api-client/wow/types/itemPages/instanceInfo";
import type { PreBisChoice } from "@mygamingassistant/api-client/wow/types/preBis/preBisChoice";
import type { PreBisWay } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";

const dungeon = (id: number, name: string): InstanceInfo => ({ id, name, kind: "dungeon", maxLevel: 60, requiredLevel: 45, entrance: null });
const boss = (instance: InstanceInfo, raid = false): PreBisWay => ({ kind: "boss", mob: "Boss", chance: 12, instance, raid });
const choice = (id: number, ways: PreBisWay[]): PreBisChoice =>
  ({ ranked: { item: { id, name: `Item ${id}` }, score: 100 - id }, ways, bind: 1 }) as unknown as PreBisChoice;

describe("preBisSlots", () => {
  const strath = dungeon(329, "Stratholme");
  const choices = new Map([
    [1, choice(1, [])],
    [2, choice(2, [boss(dungeon(409, "Molten Core"), true)])],
    [3, choice(3, [boss(strath)])],
    [4, choice(4, [boss(strath)])],
    [5, choice(5, [boss(strath)])],
  ]);
  const items = [1, 2, 3, 4, 5].map((id) => ({ item: { id } }));
  const [first, second] = preBisSlots([{ slotLabel: "Rings", wanted: 2, items }] as never, (id) => choices.get(id) as PreBisChoice);

  it("picks the best with a pre-raid way and names what it passed over", () => {
    expect(first.pick?.ranked.item.id).toBe(3);
    expect(first.fallback?.ranked.item.id).toBe(4);
    expect(first.skipped.map((c) => c.ranked.item.id)).toEqual([1, 2]);
  });

  it("gives the second ring a different item", () => {
    expect(second.label).toBe("Rings 2");
    expect(second.pick?.ranked.item.id).toBe(4);
  });
});

const proofOf = () => ({ provenance: "classic" as const });

describe("itemWays", () => {
  const vendor = (faction: string) => ({ name: `${faction} vendor`, faction, zoneId: 1, zoneName: "Zone", subzone: "", x: 1, y: 2 });
  const known = {
    sources: { vendors: [vendor("A"), vendor("H")], containers: [], drop: { levels: [60, 63], zones: ["Azshara"], mobs: [{ name: "Azuregos", chance: 1, spot: null }] } },
    quests: [],
    instanceDrops: [],
    moreInstanceDrops: 0,
  } as unknown as ItemPageSources;
  const ways = itemWays(known, [], [], { faction: "A", classId: "warlock", level: 60 }, proofOf);

  it("leaves out the other faction's vendors", () => {
    expect(ways.flatMap((w) => (w.kind === "vendor" ? [w.vendor] : []))).toEqual(["A vendor"]);
  });

  it("lists a reputation vendor once, as needing the reputation", () => {
    const reward = { side: "A", classes: null, factionName: "Argent Dawn", rank: "Revered", price: 1, vendors: [{ name: "A vendor", faction: "A", spot: null }] };
    const both = itemWays(known, [], [reward as never], { faction: "A", classId: "warlock", level: 60 }, proofOf);
    expect(both.map((w) => w.kind).filter((k) => k === "vendor" || k === "reputation")).toEqual(["reputation"]);
  });

  it("counts a world boss drop as raid loot", () => {
    const drop = ways.find((w) => w.kind === "drop");
    expect(drop && isPreRaidWay(drop)).toBe(false);
  });
});

describe("a quest Forever's files don't list", () => {
  const unlisted: PreBisWay = { kind: "quest", questId: 8574, title: "Stalwart's Battlegear", level: 60, minLevel: 60, hasPage: false, reward: proofOf(), raid: false };

  it("isn't a confirmed way to get something", () => {
    expect(isPreRaidWay(unlisted)).toBe(false);
    expect(leftOutReason([unlisted])).toBe("only a quest the Forever client doesn't list");
    expect(leftOutReason([])).toBe("no known source");
    expect(leftOutReason([boss(dungeon(409, "Molten Core"), true)])).toBe("raid only");
  });
});

describe("a quest no giver on the map offers, started by something in a raid", () => {
  const questAt = (start: unknown) =>
    itemWays(
      { sources: { vendors: [], drop: null, containers: [] }, quests: [{ id: 9120, title: "The Fall of Kel'Thuzad", level: 60, minLevel: 60, side: "N", classes: "", hasPage: true, givers: [], start }], instanceDrops: [], moreInstanceDrops: 0 } as never,
      [],
      [],
      { faction: "A", classId: "warlock", level: 60 },
      proofOf,
    )[0];

  it("needs a raid, so it isn't a pre-raid way", () => {
    expect(isPreRaidWay(questAt({ instance: { kind: "raid" } }))).toBe(false);
  });

  it("is still pre-raid when it starts inside a dungeon", () => {
    expect(isPreRaidWay(questAt({ instance: { kind: "dungeon" } }))).toBe(true);
  });
});

describe("a class quest in a dungeon the data doesn't place", () => {
  const quest = {
    id: 8422, title: "Trolls of a Feather", minLevel: 50, givers: [], enders: [], dungeonInstanceId: null, objectiveInstanceId: null,
    objectives: [{ kind: "item", id: 20606, name: "Amber Voodoo Feather", count: 2, insideDungeon: false }],
  };

  it("sends the voodoo feathers to Sunken Temple", () => {
    const step = preBisQuestStep(quest as never, "A", () => null, proofOf());
    expect(step.instanceId).toBe(109);
    expect(step.objectives[0].insideDungeon).toBe(true);
  });
});

describe("two picks from one quest", () => {
  const pick = (id: number) => ({ pick: choice(id, [{ kind: "quest", questId: 8422, title: "Q", level: 52, minLevel: 50, hasPage: true, reward: proofOf(), raid: false }]) });

  it("says you can only choose one of them", () => {
    const clashes = preBisRewardClashes([pick(20536), pick(20534), pick(5)] as never, new Map([[8422, [20536, 20534, 20530]]]));
    expect(clashes.get(20536)).toEqual(["Item 20534"]);
    expect(clashes.get(20534)).toEqual(["Item 20536"]);
    expect(clashes.has(5)).toBe(false);
  });
});

describe("preBisRuns", () => {
  const strath = dungeon(329, "Stratholme");
  const scholo = dungeon(289, "Scholomance");
  const want = (itemId: number, ways: PreBisWay[]) => ({ slot: `Slot ${itemId}`, itemId, name: `Item ${itemId}`, ways });
  const quest: PreBisWay = { kind: "quest", questId: 7, title: "Q", level: 60, minLevel: 55, hasPage: true, reward: proofOf(), raid: false };
  const chains = new Map([[7, [{ questId: 6, instanceId: 329 }, { questId: 7, instanceId: null }]]]) as never;
  const instances = new Map([[329, strath], [289, scholo]]);
  const recipe = { forName: "Robe", itemId: 90, name: "Pattern", ways: [boss(scholo), boss(dungeon(429, "Dire Maul"))] };

  const runs = preBisRuns([want(1, [boss(scholo)]), want(2, [boss(strath)]), want(3, [quest])], [recipe], chains, instances);

  it("orders dungeons by how many slots they fill, counting a quest whose chain goes inside", () => {
    expect(runs.map((r) => [r.instance.name, r.slots])).toEqual([["Stratholme", 2], ["Scholomance", 1]]);
    expect(runs[0].quests.map((q) => [q.questId, q.rewards.length])).toEqual([[7, 1]]);
  });

  it("adds a recipe to a run already worth doing, never a run of its own", () => {
    expect(runs[1].recipes.map((r) => r.itemId)).toEqual([90]);
  });
});

describe("preBisPlanView", () => {
  const zone = (id: number) => ({ id, continent: 0, bounds: [0, 1000, 0, 1000] });
  const spot = (x: number) => ({ zoneId: 1, zoneName: "Zone", subzone: "", x, y: 0 });
  const step = (questId: number, instanceId: number | null) => ({
    questId,
    title: `Q${questId}`,
    minLevel: 50,
    giver: { name: `Giver ${questId}`, spot: spot(10 * questId), insideDungeon: false },
    objectives: [],
    turnIn: { name: `Ender ${questId}`, spot: spot(10 * questId + 1) },
    instanceId,
  });
  const temple = { ...dungeon(109, "Sunken Temple"), entrance: spot(50) };
  const quest: PreBisWay = { kind: "quest", questId: 2, title: "Q2", level: 52, minLevel: 50, hasPage: true, reward: proofOf(), raid: false };
  const plan = {
    slots: [{ label: "Trinkets 1", pick: choice(7, [quest]), fallback: null, skipped: [] }],
    enchants: [],
    patterns: new Map(),
    chains: new Map([[2, [step(1, null), step(2, 109)]]]),
    instances: new Map([[109, temple]]),
    world: { zoneById: new Map([[1, zone(1)], [1413, zone(1413)], [1453, zone(1453)]]) },
  };

  it("does the whole chain up to the dungeon step before the door, and hands it in after", () => {
    const { route } = preBisPlanView(plan as never, new Set(), "A");
    expect(route[0].stops.map((s) => s.label.replace(/ (from|to) .*/, "").replace("Run Sunken Temple", "Run"))).toEqual([
      'Pick up "Q1"',
      'Turn in "Q1"',
      'Pick up "Q2"',
      "Run",
      'Turn in "Q2"',
    ]);
  });

  it("leaves a hand-in across the sea for when you're next over there", () => {
    const over = {
      ...plan,
      chains: new Map([[2, [step(1, null), { ...step(2, 109), turnIn: { name: "Far", spot: { ...spot(1), zoneId: 2 } } }]]]),
      world: { zoneById: new Map([...plan.world.zoneById, [2, { ...zone(2), continent: 1 }]]) },
    };
    const { route } = preBisPlanView(over as never, new Set(), "A");
    expect(route.map((leg) => leg.title)).toEqual(["Sunken Temple", "Out in the world"]);
    expect(route[1].stops[0].label).toBe('Turn in "Q2" to Far');
    expect(route[1].stops[0].crossesSea).toBe(true);
  });

  it("drops the run once the reward is ticked", () => {
    expect(preBisPlanView(plan as never, new Set(["7"]), "A").runs).toEqual([]);
  });
});

describe("preBisRoute", () => {
  const stop = (key: string, continent: number, wx: number): PlacedStop => ({
    key,
    label: key,
    spot: { zoneId: 1, zoneName: "", subzone: "", x: 0, y: 0 },
    continent,
    world: { continent, wx, wy: 0 },
  });

  it("finishes the starting continent before crossing, nearest next", () => {
    const route = preBisRoute({ continent: 0, world: { continent: 0, wx: 0, wy: 0 } }, [stop("far", 0, 500), stop("across", 1, 1), stop("near", 0, 10)]);
    expect(route.map((s) => s.key)).toEqual(["near", "far", "across"]);
  });
});

describe("pre-raid enchants", () => {
  const recipes = enchanting.recipes as unknown as CraftRecipe[];
  const bySpell = new Map(recipes.map((r) => [r.spell, r]));

  it("every listed enchant is in the Forever files and its effect text names each number", () => {
    for (const pick of ENCHANT_PICKS) {
      const recipe = bySpell.get(pick.spell);
      expect(recipe?.enchant, String(pick.spell)).toBe(true);
      for (const value of Object.values(pick.stats)) {
        expect(recipe?.effect, `${recipe?.name}: ${value}`).toMatch(new RegExp(`\\b${value}\\b`));
      }
    }
  });

  it("only offers shield enchants to a class that carries one", () => {
    const weights = { stats: { spirit: 1 } } as never;
    const slots = (shield: boolean) => preBisEnchantSlots(recipes, weights, new Set(), shield).map((s) => s.slot);
    expect(slots(true)).toContain("Shield");
    expect(slots(false)).not.toContain("Shield");
  });

  it("passes over a raid-only formula and says which", () => {
    const weights = { stats: { spell_power: 1, spell_damage: 1 } } as never;
    const [neck] = preBisEnchantSlots(recipes, weights, new Set([1249057]), false);
    expect(neck.best.recipe.spell).not.toBe(1249057);
    expect(neck.raidOnly?.recipe.spell).toBe(1249057);
  });
});

describe("pre-raid text helpers", () => {
  it("doesn't call a rare drop a 0% chance", () => {
    expect(chanceText(0)).toBe("under 0.1%");
    expect(chanceText(1.2)).toBe("1.2%");
  });

  it("only an item-taught recipe has a formula", () => {
    expect(formulaOf({ source: "trainer" })).toBeNull();
    expect(formulaOf({ source: "item", skill: 300, itemId: 5, item: "Formula", bop: true })).toEqual({ itemId: 5, name: "Formula", bindsOnPickup: true });
  });
});

describe("questProof", () => {
  const sources: ForeverQuestSources = {
    seen: [
      {
        source: "",
        clientBuild: 1,
        seenOn: "2026-11-23",
        attribution: "",
        columns: ["title", "rewards", "choices", "seenOn"],
        quests: { "1": ["Q", [[10, 1]], [[11, 1]], "2026-11-23"] },
      },
    ],
    api: { source: "", build: "1", quests: { "1": [12], "2": [20] }, notListed: [3] },
  };

  it("trusts an in-game capture, then Blizzard's API, and otherwise says Classic", () => {
    expect(questProof(sources, 1, 11).provenance).toBe("seen");
    expect(questProof(sources, 1, 12).provenance).toBe("client");
    expect(questProof(sources, 2, 20).provenance).toBe("client");
    expect(questProof(sources, 2, 21).provenance).toBe("classic");
    expect(questProof(sources, 3, 30).provenance).toBe("classic");
  });

  it("answers only whether the quest exists when no item is asked about", () => {
    expect(questProof(sources, 1, null).provenance).toBe("seen");
    expect(questProof(sources, 2, null).provenance).toBe("client");
    expect(questProof(sources, 3, null).provenance).toBe("classic");
  });
});

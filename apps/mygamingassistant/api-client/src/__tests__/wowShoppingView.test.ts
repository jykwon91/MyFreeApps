import { describe, expect, it } from "vitest";
import sourcesJson from "../wow/data/professions/crafting/classic/sources.json";
import enchantingJson from "../wow/data/professions/crafting/enchanting.json";
import tailoringJson from "../wow/data/professions/crafting/tailoring.json";
import trainerSkillsJson from "../wow/data/professions/crafting/classic/trainerSkills.json";
import { resolveRoute } from "../wow/crafting/craftRoute";
import { createPriceBook } from "../wow/crafting/matPrices";
import { matSourcePlan } from "../wow/crafting/matSourcePlan";
import { matLineSummary, soldToYou } from "../wow/crafting/matSources";
import { shoppingLineSource, shoppingTotal, shoppingTotalText, shoppingView } from "../wow/crafting/shoppingView";
import { CRAFTING_GUIDES } from "../wow/data/professions/crafting/craftingGuide";
import { CRAFTING_ROUTES } from "../wow/data/professions/crafting/craftingRoutes";
import { createSourceLookup, type RawSourcesFile } from "../wow/data/sourceDecode";
import type { CraftPlace } from "../wow/types/craftPlace";
import type { CraftingFile, ShoppingLine, TrainerSkills } from "../wow/types/crafting";
import { SHOPPING_SCOPE } from "../wow/types/shopping/shoppingScope";
import { FACTION } from "../wow/types/worldMap";

const FILE = tailoringJson as unknown as CraftingFile;
const LABEL = CRAFTING_GUIDES.tailoring.label;
const PLACE: CraftPlace = {
  sources: createSourceLookup(sourcesJson as unknown as RawSourcesFile),
  faction: FACTION.alliance,
  zoneId: null,
  level: null,
  file: FILE,
  vendors: { faction: FACTION.alliance, here: null, zoneById: new Map() },
};
const ENTRIES = resolveRoute(
  CRAFTING_ROUTES.tailoring,
  new Map(FILE.recipes.map((r) => [r.spell, r])),
  (trainerSkillsJson as unknown as Record<string, TrainerSkills>).tailoring,
);
const BOLT_OF_LINEN = 2996;
const LINEN_CLOTH = 2589;

const line = (id: number, count: number): ShoppingLine => ({ id, name: `Item ${id}`, count });

describe("shoppingView", () => {
  const whole = shoppingView(ENTRIES, 150, SHOPPING_SCOPE.all, PLACE, LABEL, null);
  const mine = shoppingView(ENTRIES, 150, SHOPPING_SCOPE.mine, PLACE, LABEL, null);

  it("covers the whole route, or only what is left from your skill", () => {
    expect(whole.fromSkill).toBeNull();
    expect(mine.fromSkill).toBe(150);
    expect(mine.list.buy.length).toBeGreaterThan(0);
    expect(mine.list.buy.length).toBeLessThan(whole.list.buy.length);
  });

  it("splits what to buy from what other professions make, and loses no line", () => {
    expect(mine.buyOrFarm.length + mine.madeByOthers.length).toBe(mine.list.buy.length);
    expect(mine.madeByOthers.every((l) => l.madeBy !== undefined)).toBe(true);
  });

  it("names the first three items for the closed list", () => {
    const names = whole.list.buy.slice(0, 3).map((l) => `${l.count} ${l.name}`);
    expect(whole.top).toBe(names.join(", "));
  });

  it("says nothing is left once your skill is at the end of the route", () => {
    const past = shoppingView(ENTRIES, whole.end, SHOPPING_SCOPE.mine, PLACE, LABEL, null);
    expect(past.past).toBe(true);
    expect(mine.past).toBe(false);
    expect(whole.past).toBe(false);
  });

  it("has no cost lines without prices, and prices a line by its count", () => {
    expect(whole.costOf).toBeUndefined();
    const book = createPriceBook({ [LINEN_CLOTH]: 100 }, FILE, LABEL);
    const priced = shoppingView(ENTRIES, null, SHOPPING_SCOPE.all, PLACE, LABEL, book);
    const linen = priced.list.buy.find((l) => l.id === LINEN_CLOTH);
    expect(linen).toBeDefined();
    expect(priced.costOf?.(linen!)).toBe(100 * linen!.count);
  });

  it("gives a copied-list line for where to get an item", () => {
    expect(shoppingLineSource(line(LINEN_CLOTH, 1), PLACE)).not.toBe("");
  });
});

describe("shoppingTotal", () => {
  const costs = new Map<number, number | undefined>([[1, 300], [2, undefined], [3, 50]]);
  const costOf = (l: ShoppingLine) => costs.get(l.id);

  it("adds the priced lines and counts the rest", () => {
    expect(shoppingTotal([line(1, 1), line(2, 1), line(3, 1)], costOf)).toEqual({ total: 350, unpriced: 1 });
  });

  it("says what it leaves out", () => {
    expect(shoppingTotalText([line(1, 1), line(2, 1)], costOf)?.rest).toBe(", not counting 1 item with no auction price");
    expect(shoppingTotalText([line(1, 1)], costOf)?.rest).toBe("");
  });

  it("is null when no line has a price, so 0 never reads as free", () => {
    expect(shoppingTotalText([line(2, 1)], costOf)).toBeNull();
  });
});

describe("matSourcePlan", () => {
  it("only says 'you make this' for your own craft that isn't skinned", () => {
    const plan = matSourcePlan(BOLT_OF_LINEN, PLACE, LABEL);
    expect(plan.makeOnly).toBe(true);
    expect(plan.alsoMake).toBe(true);
    expect(plan.askMaker).toBe(false);
    expect(matLineSummary(BOLT_OF_LINEN, PLACE, LABEL)).toBe("You make this (Tailoring)");
  });

  it("sends a raw material to its places, not to a maker", () => {
    const plan = matSourcePlan(LINEN_CLOTH, PLACE, LABEL);
    expect(plan.makeOnly).toBe(false);
    expect(plan.madeBy).toBeNull();
    expect(plan.askMaker).toBe(false);
    expect(plan.known).toBe(true);
  });

  it("asks for another profession's work when no vendor of yours sells it", () => {
    const other = Object.entries(FILE.madeBy).find(([id, by]) => by !== LABEL && matSourcePlan(Number(id), PLACE, LABEL).askMaker);
    expect(other).toBeDefined();
    expect(matSourcePlan(Number(other![0]), PLACE, LABEL).madeBy).toBe(other![1]);
  });

  it("does not send you to a player for what a vendor of yours sells (a Copper Rod)", () => {
    const enchanting = enchantingJson as unknown as CraftingFile;
    const place: CraftPlace = { ...PLACE, file: enchanting };
    const vendorSold = Object.entries(enchanting.madeBy).find(([id, by]) => by !== "Enchanting" && soldToYou(place.sources.reagent(Number(id)), place.faction));
    expect(vendorSold).toBeDefined();
    expect(matSourcePlan(Number(vendorSold![0]), place, "Enchanting").askMaker).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { FOODS, TRAINER_SKILLS } from "../wow/data/food/foodData";
import { foodDetailSourcesParagraph, foodPickerNoteParagraphs } from "../wow/data/food/foodNoteCopy";
import { FOOD_SOURCES } from "../wow/data/food/recipeSourceData";
import { formatCost } from "../wow/crafting/matPrices";
import { cookOrBuyVerdict } from "../wow/food/foodPriceText";
import { cookingSkillGap, cookingSpotText, describeWho, foodEffect, pickKindLabel } from "../wow/food/foodText";
import { loadFoodPageData } from "../wow/food/loadFoodPageData";
import { rankFoods } from "../wow/food/rankFoods";
import { fishingWatersText, shownDrop } from "../wow/food/recipeSources";
import type { DropSource } from "../wow/types/recipeSources";
import { FACTION } from "../wow/types/worldMap";
import { PROVENANCE } from "../wow/types/provenance/provenance";

function pickFor(activity: "leveling" | "healing") {
  const result = rankFoods(FOODS, { level: 35, levelCap: 60, classId: "warrior", specId: "leveling", activity, cookingSkill: null }, TRAINER_SKILLS);
  if (!result.top) throw new Error("no pick");
  return result.top;
}

describe("loading what the food pages read", () => {
  it("has the foods, the conjured and bought ones, the sources, the build and the Classic data's name", async () => {
    const data = await loadFoodPageData();
    expect(data.foods).toBe(FOODS);
    expect(data.consumables.length).toBeGreaterThan(0);
    expect(data.sources).toBe(FOOD_SOURCES);
    expect(data.build).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
    expect(data.sourcesName).toBe("cmangos/classic-db");
  });

  it("loads once", async () => {
    expect(await loadFoodPageData()).toBe(await loadFoodPageData());
  });
});

describe("the words both apps use for a food", () => {
  it("says who a pick is for, with the spec when one is chosen", () => {
    expect(describeWho({ classId: "warrior", specId: "leveling" }, 35)).toBe("a level 35 Warrior");
    expect(describeWho({ classId: "warrior", specId: "fury" }, 35)).toBe("a level 35 Fury Warrior");
  });

  it("describes the food in the terms its activity ranks it by", () => {
    const pick = pickFor("leveling");
    expect(foodEffect(pick, "leveling")).toMatch(/^\+\d+ /);
    const healing = pickFor("healing");
    expect(foodEffect(healing, "healing")).toMatch(/health over \d+ sec$/);
  });

  it("tags a drink or a feast, and no other kind", () => {
    expect([pickKindLabel("drink"), pickKindLabel("feast"), pickKindLabel("food"), pickKindLabel("other")]).toEqual(["Drink", "Feast", null, null]);
  });

  it("says what to cook it at", () => {
    expect(cookingSpotText("Iron Oven")).toMatch(/^At an Iron Oven/);
    expect(cookingSpotText("Cooking Fire")).toMatch(/^Next to a cooking fire/);
    expect(cookingSpotText(null)).toBe("Anywhere — no fire needed.");
  });

  it("says how far a Cooking skill is from the recipe's", () => {
    expect(cookingSkillGap(60, 75)).toBe("You have 60 — 15 to go.");
    expect(cookingSkillGap(80, 75)).toBe("You have 80.");
    expect(cookingSkillGap(60, null)).toBe("You have 60.");
  });
});

describe("buy or cook", () => {
  it("says which is cheaper and by how much", () => {
    expect(cookOrBuyVerdict({ total: 2_000, missing: [], materials: 1 }, 5_000)).toBe(`Cheaper to cook: saves ${formatCost(3_000)} on each one.`);
    expect(cookOrBuyVerdict({ total: 6_000, missing: [], materials: 1 }, 5_000)).toBe(`Cheaper to buy: ${formatCost(1_000)} less than the ingredients.`);
  });

  it("says nothing when an ingredient or the food has no price, or they cost the same", () => {
    expect(cookOrBuyVerdict({ total: 2_000, missing: ["Meat"], materials: 2 }, 5_000)).toBeNull();
    expect(cookOrBuyVerdict({ total: 2_000, missing: [], materials: 1 }, undefined)).toBeNull();
    expect(cookOrBuyVerdict({ total: 5_000, missing: [], materials: 1 }, 5_000)).toBeNull();
  });
});

describe("where an ingredient is fished from", () => {
  it("names the first four waters and counts the rest", () => {
    expect(fishingWatersText(["A", "B"])).toBe("A, B");
    expect(fishingWatersText(["A", "B", "C", "D", "E", "F"])).toBe("A, B, C, D and 2 more");
  });
});

describe("which drops a source list shows", () => {
  const sources = FOOD_SOURCES.reagent(13_760);
  const drop = { world: false, levels: [1, 2], mobs: [], more: 0, zones: [] } as unknown as DropSource;

  it("hides the mobs that drop what you can also fish for, when asked to prefer easy sources", () => {
    const fished = { ...sources, fishing: ["Tanaris"], drop };
    expect(shownDrop(fished, FACTION.alliance, null, true)).toBeNull();
    expect(shownDrop(fished, FACTION.alliance, null, false)).toBe(drop);
  });

  it("keeps them when nothing easier is known", () => {
    const farmed = { ...sources, fishing: [], containers: [], vendors: [], drop };
    expect(shownDrop(farmed, FACTION.alliance, null, true)).toBe(drop);
  });
});

describe("the notes under the food pages", () => {
  it("names the build and the weights the picker ranks with, and tags what is not confirmed", () => {
    const paragraphs = foodPickerNoteParagraphs("the Warrior leveling rule of thumb", "1.60.1.70707");
    expect(paragraphs[0][0]).toContain("build 1.60.1.70707");
    expect(paragraphs[0][0]).toContain("the Warrior leveling rule of thumb");
    expect(paragraphs[1]).toContainEqual({ provenance: PROVENANCE.unconfirmed });
    expect(paragraphs[2]).toContainEqual({ provenance: PROVENANCE.classic });
  });

  it("tags the vendors and drops as Classic and the recipe as the client's", () => {
    const sourcesNote = foodDetailSourcesParagraph("cmangos/classic-db", "1.60.1.70707");
    expect(sourcesNote.filter((segment) => typeof segment !== "string")).toEqual([{ provenance: PROVENANCE.classic }, { provenance: PROVENANCE.client }]);
    expect(sourcesNote[0]).toBe("Vendors, quests, drops and drop chances (cmangos/classic-db): ");
  });
});

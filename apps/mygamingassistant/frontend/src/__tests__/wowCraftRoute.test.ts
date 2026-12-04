import { describe, expect, it } from "vitest";
import tailoringJson from "@mygamingassistant/api-client/wow/data/professions/crafting/tailoring.json";
import enchantingJson from "@mygamingassistant/api-client/wow/data/professions/crafting/enchanting.json";
import alchemyJson from "@mygamingassistant/api-client/wow/data/professions/crafting/alchemy.json";
import blacksmithingJson from "@mygamingassistant/api-client/wow/data/professions/crafting/blacksmithing.json";
import leatherworkingJson from "@mygamingassistant/api-client/wow/data/professions/crafting/leatherworking.json";
import engineeringJson from "@mygamingassistant/api-client/wow/data/professions/crafting/engineering.json";
import firstaidJson from "@mygamingassistant/api-client/wow/data/professions/crafting/firstaid.json";
import trainerSkillsJson from "@mygamingassistant/api-client/wow/data/professions/crafting/classic/trainerSkills.json";
import {
  currentEntryIndex,
  expectedCrafts,
  learnAt,
  learnSkill,
  mustAcquire,
  parseSkill,
  resolveRoute,
  skillColors,
  sourceUnknown,
} from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { learnText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import { shoppingList, shoppingListText } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { effectText } from "@mygamingassistant/api-client/wow/crafting/craftEffect";
import { CRAFTING_FEATURES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingFeatures";
import { CRAFTING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingGuide";
import { CRAFTING_ROUTES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingRoutes";
import { CRAFTING_RANKS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import { createSourceLookup, type RawSourcesFile } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import sourcesJson from "@mygamingassistant/api-client/wow/data/professions/crafting/classic/sources.json";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { CraftingFile, CraftingProfession, CraftRecipe, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";

const SOURCES = createSourceLookup(sourcesJson as unknown as RawSourcesFile);

const FILES: Record<CraftingProfession, CraftingFile> = {
  tailoring: tailoringJson as unknown as CraftingFile,
  enchanting: enchantingJson as unknown as CraftingFile,
  alchemy: alchemyJson as unknown as CraftingFile,
  blacksmithing: blacksmithingJson as unknown as CraftingFile,
  leatherworking: leatherworkingJson as unknown as CraftingFile,
  engineering: engineeringJson as unknown as CraftingFile,
  firstaid: firstaidJson as unknown as CraftingFile,
};
const TRAINER_SKILLS = trainerSkillsJson as unknown as Record<CraftingProfession, TrainerSkills>;
const PROFESSIONS = ["tailoring", "enchanting", "alchemy", "blacksmithing", "leatherworking", "engineering", "firstaid"] as const;

function recipeMap(file: CraftingFile): Map<number, CraftRecipe> {
  return new Map(file.recipes.map((r) => [r.spell, r]));
}

function resolved(profession: CraftingProfession) {
  return resolveRoute(CRAFTING_ROUTES[profession], recipeMap(FILES[profession]), TRAINER_SKILLS[profession]);
}

const BOLT_OF_LINEN = 2996;
const LINEN_CLOTH = 2589;

describe("expectedCrafts", () => {
  const recipe = { yellow: 25, grey: 50 };

  it("counts one craft per point while orange", () => {
    expect(expectedCrafts(recipe, 1, 25)).toBe(24);
  });

  it("needs more crafts as the recipe fades toward grey", () => {
    // 25 -> 26 is a sure point (chance 25/25); 45 -> 46 is 5/25, so five crafts.
    expect(expectedCrafts(recipe, 25, 26)).toBe(1);
    expect(expectedCrafts(recipe, 45, 46)).toBe(5);
    expect(expectedCrafts(recipe, 25, 45)).toBeGreaterThan(20);
  });

  it("never gives a point at grey", () => {
    expect(expectedCrafts(recipe, 49, 51)).toBe(Number.POSITIVE_INFINITY);
  });

  it("puts green half-way", () => {
    expect(skillColors(recipe)).toEqual({ yellow: 25, green: 38, grey: 50 });
  });
});

describe("currentEntryIndex and parseSkill", () => {
  const entries = [{ step: { from: 1, to: 50 } }, { step: { from: 50, to: 95 } }];

  it("picks the row that still raises your skill", () => {
    expect(currentEntryIndex(entries, null)).toBeNull();
    expect(currentEntryIndex(entries, 1)).toBe(0);
    expect(currentEntryIndex(entries, 50)).toBe(1);
    expect(currentEntryIndex(entries, 94)).toBe(1);
    expect(currentEntryIndex(entries, 95)).toBe(2);
  });

  it("accepts only whole skills from 1 to 300", () => {
    expect(parseSkill("120")).toBe(120);
    expect(parseSkill(300)).toBe(300);
    for (const bad of ["", "0", "301", "12.5", "abc", null, undefined]) expect(parseSkill(bad)).toBeNull();
  });
});

describe("learnAt", () => {
  const base: CraftRecipe = { spell: 1, name: "X", yellow: 60, grey: 95, reagents: [], learn: { source: "trainer" } };

  it("uses the Forever trainer skill and flags it when it moved from Classic", () => {
    expect(learnAt(base, { "1": { classic: 60, forever: 60 } })).toEqual({ kind: "trainer", skill: 60, estimated: false, newInForever: false });
    expect(learnAt(base, { "1": { classic: 60, forever: 50 } })).toEqual({ kind: "trainer", skill: 50, estimated: true, newInForever: false });
    expect(learnAt(base, {})).toEqual({ kind: "trainer", skill: 60, estimated: true, newInForever: false });
  });

  it("never points a recipe Forever added at a Classic trainer", () => {
    const added: CraftRecipe = { ...base, newInForever: true };
    expect(learnAt(added, {})).toMatchObject({ kind: "trainer", newInForever: true });
    expect(sourceUnknown(added)).toBe(true);
    expect(sourceUnknown(base)).toBe(false);
    expect(sourceUnknown({ ...added, learn: { source: "start", skill: 1 } })).toBe(false);
  });

  it("keeps patterns and starting recipes", () => {
    expect(learnSkill(learnAt({ ...base, learn: { source: "start", skill: 1 } }, {}))).toBe(1);
    const item = learnAt({ ...base, learn: { source: "item", skill: 175, itemId: 9, item: "Pattern: X" } }, {});
    expect(item).toEqual({ kind: "item", skill: 175, itemId: 9, item: "Pattern: X", estimated: false });
  });

  it("sends a quest or NPC recipe to its Classic teacher, not a trainer", () => {
    const quest = learnAt({ ...base, learn: { source: "quest", quests: [{ id: 6032, title: "Sacred Cloth" }] } }, {});
    expect(quest).toEqual({ kind: "quest", skill: 60, quests: [{ id: 6032, title: "Sacred Cloth" }] });
    expect(learnText(quest, "Tailoring")).toBe("Quest: Sacred Cloth (Classic), at about skill 60");
    const npc = learnAt({ ...base, learn: { source: "npc", npcs: ["Journal of Jandice Barov"] } }, {});
    expect(learnText(npc, "Tailoring")).toBe("Taught by Journal of Jandice Barov (Classic), at about skill 60");
    expect(mustAcquire({ ...base, learn: { source: "npc", npcs: ["Gloom'rel"] } })).toBe(true);
    expect(mustAcquire(base)).toBe(false);
  });

  it("says about for a Classic pattern's moved skill", () => {
    const item = learnAt({ ...base, learn: { source: "item", skill: 65, itemId: 6273, item: "Pattern: Green Woolen Robe", estimated: true } }, {});
    expect(learnText(item, "Tailoring")).toBe("Pattern: Green Woolen Robe (about skill 65)");
  });
});

describe("shoppingList", () => {
  const tailoring = resolved("tailoring");

  it("turns bolts into cloth, after counting the bolts the route makes", () => {
    const list = shoppingList(tailoring, null, FILES.tailoring, "Tailoring");
    expect(list.buy.some((l) => l.id === BOLT_OF_LINEN)).toBe(false);
    const linen = list.buy.find((l) => l.id === LINEN_CLOTH);
    expect(linen?.count).toBeGreaterThan(0);
    expect(shoppingListText(list)).toContain("Linen Cloth");
  });

  it("only lists what is still ahead of your skill", () => {
    const whole = shoppingList(tailoring, null, FILES.tailoring, "Tailoring");
    const late = shoppingList(tailoring, 250, FILES.tailoring, "Tailoring");
    expect(late.buy.some((l) => l.id === LINEN_CLOTH)).toBe(false);
    expect(late.buy.length).toBeLessThan(whole.buy.length);
  });
});

describe("Engineering item lines", () => {
  const rows = resolved("engineering").flatMap((e) => (e.kind === "craft" ? [e] : []));
  const text = (spell: number) => {
    const row = rows.find((e) => e.recipe.spell === spell);
    if (!row) throw new Error(`no route row for ${spell}`);
    return effectText(row.recipe, FILES.engineering, "Engineering");
  };

  it("shows the client's tooltip, with the rolled damage as a range", () => {
    expect(text(3962)).toMatch(/^Inflicts 132 to 218 Fire damage/);
    expect(text(12619)).toMatch(/^Inflicts 255 to 345 Fire damage/);
  });

  it("calls a part with no tooltip a part, and says nothing it can't back with data", () => {
    expect(text(3918)).toBe("A part for other Engineering recipes.");
    expect(text(3924)).toBe("A part for other Engineering recipes.");
    // The spanner is a tool, not a reagent, and its tooltip has no use line.
    expect(text(7430)).toBeNull();
  });

  it("is only switched on for Engineering", () => {
    const on = Object.entries(CRAFTING_FEATURES).filter(([, f]) => f.effects).map(([p]) => p);
    expect(on).toEqual(["engineering"]);
    // Enchanting carries effects too (Help cards and recipe hovers), but its route doesn't show them.
    // Every profession's camp objects carry their tooltip for the "Camp objects" section.
    for (const p of PROFESSIONS) if (p !== "engineering" && p !== "enchanting") expect(FILES[p].recipes.some((r) => r.effect && !r.camp)).toBe(false);
    expect(FILES.enchanting.recipes.some((r) => r.effect)).toBe(true);
  });
});

describe("Enchanting 110–140", () => {
  it("uses trainer recipes, not a limited-stock formula", () => {
    const rows = resolved("enchanting").filter((e) => e.kind === "craft" && e.step.from >= 110 && e.step.to <= 140);
    expect(rows.map((e) => e.kind === "craft" && e.recipe.spell)).toEqual([7779, 13421]);
    for (const row of rows) expect(row.kind === "craft" && row.recipe.learn.source).toBe("trainer");
  });
});

describe.each(PROFESSIONS)("%s route data", (profession) => {
  const file = FILES[profession];
  const entries = resolved(profession);

  it("runs without gaps from 1 to 300", () => {
    expect(entries[0].step.from).toBe(1);
    expect(entries[entries.length - 1].step.to).toBe(300);
    for (let i = 1; i < entries.length; i++) expect(entries[i].step.from).toBe(entries[i - 1].step.to);
  });

  it("only crafts recipes you can learn by then and that still give points", () => {
    for (const entry of entries) {
      if (entry.kind !== "craft") {
        for (const recipe of entry.recipes) expect(recipe.grey, recipe.name).toBeGreaterThan(entry.step.from);
        continue;
      }
      expect(learnSkill(entry.learn), entry.recipe.name).toBeLessThanOrEqual(entry.step.from);
      expect(entry.step.to, entry.recipe.name).toBeLessThan(entry.recipe.grey);
      expect(Number.isFinite(entry.crafts)).toBe(true);
    }
  });

  it("makes each tool it needs before the row that needs it", () => {
    entries.forEach((entry, i) => {
      if (entry.kind !== "craft" || !entry.recipe.tool) return;
      const tool = entry.recipe.tool.id;
      const makerIndex = entries.findIndex((e) => e.kind === "craft" && e.recipe.creates?.id === tool);
      if (makerIndex !== -1) expect(makerIndex, entry.recipe.name).toBeLessThan(i);
    });
  });

  it("trains each rank before the route goes past its cap", () => {
    let cap = 75;
    for (const entry of entries) {
      const reached = CRAFTING_RANKS[profession].filter((r) => r.skill <= entry.step.from);
      const rank = reached[reached.length - 1];
      if (rank) cap = rank.cap;
      expect(entry.step.to, `${entry.step.from}-${entry.step.to}`).toBeLessThanOrEqual(cap);
    }
  });

  // A hand-route row that needs a Pattern / Formula must say where to get it —
  // the data's vendor / drop list, or a note. Else the guide routes you
  // through a recipe you can't find (the old Enchanting 110–130 row).
  it("says where to get every pattern or formula it needs", () => {
    for (const entry of entries) {
      if (entry.kind !== "craft" || entry.recipe.learn.source !== "item") continue;
      const known = hasSources(SOURCES.recipe(entry.recipe.learn.itemId));
      expect(known || Boolean(entry.step.note), `${entry.step.from}-${entry.step.to} ${entry.recipe.learn.item}`).toBe(true);
    }
    for (const entry of entries) {
      if (entry.kind !== "options") continue;
      for (const option of entry.step.options) expect(option.detail, `option ${option.spell}`).not.toBe("");
    }
  });

  it("states the right number of new Forever recipes", () => {
    const count = file.recipes.filter((r) => r.newInForever).length;
    expect(CRAFTING_GUIDES[profession].forever.some((c) => c.text.includes(`adds ${count} `))).toBe(true);
  });

  it("states how many Forever recipes have no known source yet", () => {
    const count = file.recipes.filter(sourceUnknown).length;
    if (count === 0) return;
    expect(CRAFTING_GUIDES[profession].forever.some((c) => c.text.startsWith(`${count} Forever recipes: source not known yet`))).toBe(true);
  });

  it("never sends you to a Classic source for a recipe Forever added", () => {
    for (const entry of entries) {
      if (entry.kind !== "craft" || !entry.recipe.newInForever || entry.learn.kind !== "trainer") continue;
      expect(entry.learn.newInForever, entry.recipe.name).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import { goalDoneText, goalIsDone } from "../wow/lib/goalPlanner/goalDone";
import { craftRowIcon } from "../wow/lib/goalPlanner/craftRowIcon";
import { ignoredGoalParts } from "../wow/lib/goalPlanner/ignoredGoalParts";
import { phaseFirstNumbers } from "../wow/lib/goalPlanner/phaseFirstNumbers";
import { planNoteIsWarning } from "../wow/lib/goalPlanner/planNoteIsWarning";
import { craftRowSubtitle, legLineText, shoppingLineSubtitle, stopDetailText, taughtCountText } from "../wow/lib/goalPlanner/planRowText";
import { planSummaryLine } from "../wow/lib/goalPlanner/planSummary";
import { mapThereHref, routeThereHref } from "../wow/lib/goalPlanner/routeThereHref";
import { PROFESSION_SKILL_LINES } from "../wow/data/professions/professionSkillLines";
import { PLAN_NOTE_KIND } from "../wow/types/goalPlanner/planNoteKind";
import { FACTION } from "../wow/types/worldMap";
import { ENDPOINT_KIND } from "../wow/worldMap/trip";
import type { PlanCraftRow } from "../wow/types/goalPlanner/planCraftRow";
import type { PlanPhase } from "../wow/types/goalPlanner/planPhase";
import type { PlanShoppingLine } from "../wow/types/goalPlanner/planShoppingLine";
import type { WowIconFile } from "../wow/types/icons/wowIconFile";
import type { OrderedStop } from "../wow/types/goalPlanner/orderedStop";

const ICONS: WowIconFile = {
  source: "test",
  build: "1",
  items: { "3914": [111, 2] },
  spells: { "2963": 222 },
  files: [],
  skills: { [String(PROFESSION_SKILL_LINES.tailoring)]: 333 },
};

const ROW: PlanCraftRow = { profession: "tailoring", name: "Bolt of Linen Cloth", spell: 2963, itemId: 3914, from: 40, to: 75, trainerSkill: null, crafts: 12, cost: undefined };

describe("planNoteIsWarning", () => {
  it.each([
    [PLAN_NOTE_KIND.level, true],
    [PLAN_NOTE_KIND.skill, true],
    [PLAN_NOTE_KIND.tooMany, true],
    [PLAN_NOTE_KIND.noSource, true],
    [PLAN_NOTE_KIND.offRoute, true],
    [PLAN_NOTE_KIND.done, false],
    [PLAN_NOTE_KIND.price, false],
  ])("%s is %s", (kind, warning) => {
    expect(planNoteIsWarning(kind)).toBe(warning);
  });
});

describe("phaseFirstNumbers", () => {
  const phase = (stops: number): PlanPhase => ({ index: 0, title: "", when: "", stops: Array.from({ length: stops }, () => ({}) as OrderedStop), crafting: [] });
  it("runs the numbers on through every trip", () => {
    expect(phaseFirstNumbers([phase(2), phase(0), phase(3), phase(1)])).toEqual([1, 3, 3, 6]);
  });
  it("is empty with no trips", () => {
    expect(phaseFirstNumbers([])).toEqual([]);
  });
});

describe("the plan's row text", () => {
  it("says a craft row's skills, and when a trainer teaches it", () => {
    expect(craftRowSubtitle(ROW)).toBe("Tailoring 40–75");
    expect(craftRowSubtitle({ ...ROW, trainerSkill: 50 })).toBe("Tailoring 40–75 · trainer teaches it at 50");
  });

  it("says a shopping line's professions, and what makes it", () => {
    const line: PlanShoppingLine = { id: 1, name: "Linen Cloth", count: 4, unit: 10, total: 40, professions: ["tailoring", "firstaid"], makeWith: null };
    expect(shoppingLineSubtitle(line)).toBe("Tailoring, First Aid");
    expect(shoppingLineSubtitle({ ...line, professions: ["tailoring"], makeWith: "tailoring" })).toBe("Tailoring · or make it with Tailoring");
  });

  it("adds a vendor's price to how a stop is done, and nothing when nothing is bought", () => {
    expect(stopDetailText({ detail: "Buy the Expert Cookbook", cost: 12_005 })).toBe("Buy the Expert Cookbook · 1g 20s 5c");
    expect(stopDetailText({ detail: "From a Tailoring trainer", cost: null })).toBe("From a Tailoring trainer");
  });

  it("says how to get to a stop, or that no travel is known", () => {
    expect(legLineText({ seconds: 300, yards: 100, summary: "walk → fly to Booty Bay" })).toBe("about 5 min · walk → fly to Booty Bay");
    expect(legLineText(null)).toBe("No known travel from the stop before");
  });

  it("counts the recipes a visit teaches", () => {
    expect(taughtCountText(1)).toBe("1 recipe to learn here");
    expect(taughtCountText(3)).toBe("3 recipes to learn here");
  });
});

describe("craftRowIcon", () => {
  it("prefers the made item, then the spell, then the profession", () => {
    expect(craftRowIcon(ROW, ICONS)).toEqual({ fileDataId: 111, quality: "uncommon" });
    expect(craftRowIcon({ ...ROW, itemId: null }, ICONS)).toEqual({ fileDataId: 222, quality: null });
    expect(craftRowIcon({ ...ROW, itemId: null, spell: null }, ICONS)).toEqual({ fileDataId: 333, quality: null });
  });
  it("has none when the file doesn't know it", () => {
    expect(craftRowIcon({ ...ROW, itemId: 9, spell: null, profession: "cooking" }, ICONS)).toBeNull();
  });
});

describe("ignoredGoalParts", () => {
  it("counts nothing for a link with no goals", () => {
    expect(ignoredGoalParts(null, null)).toEqual({ professions: 0, recipes: 0 });
    expect(ignoredGoalParts("", "")).toEqual({ professions: 0, recipes: 0 });
  });
  it("counts what can't be read and what repeats", () => {
    expect(ignoredGoalParts("tailoring.40.300~mining.1.300~tailoring.10.150~cooking.x.300", "tailoring:3914,junk,tailoring:3914")).toEqual({ professions: 3, recipes: 2 });
  });
  it("counts nothing when every part reads", () => {
    expect(ignoredGoalParts("tailoring.40.300~cooking.0.150", "tailoring:3914")).toEqual({ professions: 0, recipes: 0 });
  });
});

describe("goalIsDone", () => {
  const goal = { profession: "tailoring", current: 230, target: 225 } as const;
  it("is done at or past the goal, and for a goal of nothing to learn", () => {
    expect(goalIsDone(goal)).toBe(true);
    expect(goalIsDone({ ...goal, current: 225 })).toBe(true);
    expect(goalIsDone({ ...goal, current: 224 })).toBe(false);
  });
  it("says so in words", () => {
    expect(goalDoneText(goal)).toBe("Tailoring is already at 230, so it has nothing to do.");
  });
});

describe("the map links", () => {
  const to = { kind: ENDPOINT_KIND.npc, poiId: "5482" } as const;
  it("opens the map on the place and nothing more", () => {
    expect(mapThereHref(to)).toBe("/wow-forever/map?to=npc%3A5482");
  });
  it("leaves the website's directions link as it was", () => {
    expect(routeThereHref(to, null, FACTION.alliance)).toBe("/wow-forever/map?faction=A&to=npc%3A5482&dir=1");
  });
});

describe("planSummaryLine", () => {
  const summaryOf = (gold: string, travel: string, crafts: number) => ({
    gold: { value: gold, detail: "" },
    travel: { value: travel, detail: "" },
    crafts: { value: String(crafts), detail: "" },
    craftCount: crafts,
  });
  it("puts the three totals on one line", () => {
    expect(planSummaryLine(summaryOf("~1g 20s", "about 5 min", 12))).toBe("Gold ~1g 20s · Travel about 5 min · 12 crafts");
  });
  it("keeps the dash where there are no prices", () => {
    expect(planSummaryLine(summaryOf("—", "about 1 min", 0))).toBe("Gold — · Travel about 1 min · 0 crafts");
  });
  it("says one craft in the singular", () => {
    expect(planSummaryLine(summaryOf("~1g", "about 1 min", 1))).toBe("Gold ~1g · Travel about 1 min · 1 craft");
    expect(planSummaryLine(summaryOf("~1g", "about 1 min", 2))).toContain("2 crafts");
  });
});

import { describe, expect, it } from "vitest";
import { rowCostText } from "../wow/crafting/rowCostText";
import { PROFESSION } from "../wow/data/professions/professionTypes";
import { foreverCheckedText } from "../wow/data/professions/professionsStatus";
import { MINE_GROUP_LABEL, pickerGroups } from "../wow/lib/professions/pickerGroups";
import { routeBasisText, routeTotalText } from "../wow/lib/professions/routeCostText";
import { routeStatusLine } from "../wow/lib/professions/routeStatusLine";
import { CRAFTING_PROFESSION, type CraftRecipe, type ResolvedRouteEntry } from "../wow/types/crafting";

const recipe = { spell: 1, name: "Linen Belt" } as CraftRecipe;
const craft = { kind: "craft", step: { to: 50 }, recipe } as unknown as ResolvedRouteEntry;
const options = { kind: "options", step: { title: "Pick one" }, recipes: [] } as unknown as ResolvedRouteEntry;

describe("routeStatusLine", () => {
  it("says nothing without a skill", () => expect(routeStatusLine([craft], null)).toBeNull());
  it("names the recipe to craft and where to", () => expect(routeStatusLine([craft], 0)).toBe("Craft Linen Belt until 50."));
  it("names the last stretch", () => expect(routeStatusLine([craft, options], 1)).toBe("You're on the last stretch: Pick one."));
  it("says when the skill is past the route", () => expect(routeStatusLine([craft], 1)).toBe("You're past the end of this route."));
});

describe("pickerGroups", () => {
  it("is the three groups as they are with no character", () => {
    expect(pickerGroups([]).map((g) => g.label)).toEqual(["Crafting", "Gathering", "Secondary"]);
  });

  it("lists the character's own professions first, in their order, and drops them and any emptied group from the rest", () => {
    const groups = pickerGroups([PROFESSION.mining, CRAFTING_PROFESSION.tailoring]);
    expect(groups[0]).toEqual({ label: MINE_GROUP_LABEL, options: [expect.objectContaining({ id: "mining" }), expect.objectContaining({ id: "tailoring" })] });
    expect(groups.slice(1).flatMap((g) => g.options.map((o) => o.id))).not.toEqual(expect.arrayContaining(["mining", "tailoring"]));
  });

  it("drops a group whose professions are all the character's", () => {
    const gathering = [PROFESSION.herbalism, PROFESSION.mining, PROFESSION.skinning];
    expect(pickerGroups(gathering).map((g) => g.label)).toEqual([MINE_GROUP_LABEL, "Crafting", "Secondary"]);
  });
});

describe("route cost text", () => {
  it("states the estimate when every row is priced", () => expect(routeTotalText(480000, 300, false, false, false)).toMatch(/^Estimated cost to 300: /));
  it("says where the total stops when a row has no price", () => {
    expect(routeTotalText(10000, 120, true, false, false)).toMatch(/^Estimated cost to reach skill 120: .*Past that, a row needs something with no auction price\.$/);
  });
  it("says why there is nothing to total when the next row is a choice", () => {
    expect(routeTotalText(0, 120, true, true, false)).toBe("Your next row is a choice of recipes, so there's no estimate for it.");
  });
  it("counts the materials priced for you, and the ones set by hand", () => {
    expect(routeBasisText(8, 9, 0)).toBe("Priced 8 of 9 materials automatically.");
    expect(routeBasisText(8, 9, 1)).toBe("Priced 8 of 9 materials automatically · 1 you set yourself.");
  });
});

describe("rowCostText", () => {
  it("says nothing before prices are in", () => expect(rowCostText({})).toBeNull());
  it("gives the cost when the row has one", () => expect(rowCostText({ source: "priced", cost: 12000 })).toMatchObject({ kind: "cost" }));
  it("names the first two materials with no price, and counts the rest", () => {
    const missing = [{ id: 1, name: "A" }, { id: 2, name: "B" }, { id: 3, name: "C" }];
    expect(rowCostText({ source: "priced", missing })).toEqual({ kind: "unknown", text: "Cost unknown — no auction price for A, B and 1 more" });
    expect(rowCostText({ source: "priced", missing: missing.slice(0, 2) })?.text).toBe("Cost unknown — no auction price for A and B");
  });
  it("says nothing when the row has no cost and nothing missing", () => expect(rowCostText({ source: "default" })).toBeNull());
});

describe("foreverCheckedText", () => {
  it("carries the date", () => expect(foreverCheckedText("2026-11-05")).toContain("on 2026-11-05"));
});

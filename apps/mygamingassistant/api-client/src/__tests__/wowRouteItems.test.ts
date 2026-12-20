import { describe, expect, it } from "vitest";
import { routeItems, stateOf } from "../wow/crafting/routeItems";
import type { CraftingRank } from "../wow/data/professions/crafting/craftingTrainers";
import type { ResolvedRouteEntry } from "../wow/types/crafting";

function craft(from: number, to: number, spell: number, extra: object = {}): ResolvedRouteEntry {
  return { kind: "craft", step: { from, to, spell }, recipe: { spell, name: `r${spell}`, ...extra }, crafts: 1, learn: { kind: "start" } } as unknown as ResolvedRouteEntry;
}
const rank = (skill: number) => ({ skill, name: `rank${skill}` }) as unknown as CraftingRank;

describe("stateOf", () => {
  it("is ahead without a skill, done above your row, current on it and ahead below", () => {
    expect(stateOf(2, null)).toBe("ahead");
    expect(stateOf(0, 1)).toBe("done");
    expect(stateOf(1, 1)).toBe("current");
    expect(stateOf(2, 1)).toBe("ahead");
  });
});

const label = (item: ReturnType<typeof routeItems>[number]) => (item.kind === "rank" ? `rank${item.rank.skill}` : item.kind);

describe("routeItems", () => {
  const entries = [craft(1, 50, 1), craft(50, 100, 2), craft(100, 150, 3)];

  it("puts each rank-up before the first row that ends past its skill, once", () => {
    expect(routeItems(entries, [rank(50), rank(125)], null).map(label)).toEqual(["entry", "rank50", "entry", "rank125", "entry"]);
  });

  it("puts the fork before the first row past its skill, only when asked", () => {
    expect(routeItems(entries, [], null, 60).map(label)).toEqual(["entry", "fork", "entry", "entry"]);
    expect(routeItems(entries, [], null).map(label)).toEqual(["entry", "entry", "entry"]);
  });

  it("gives each row its state against your row", () => {
    const states = routeItems(entries, [], 1).flatMap((i) => (i.kind === "entry" ? [i.state] : []));
    expect(states).toEqual(["done", "current", "ahead"]);
  });

  it("marks a recipe that makes a tool a later row needs", () => {
    const tool = craft(1, 50, 1, { creates: { id: 99 } });
    const user = craft(50, 100, 2, { tool: { id: 99, name: "Rod" } });
    const flags = routeItems([tool, user], [], null).flatMap((i) => (i.kind === "entry" ? [i.makesTool] : []));
    expect(flags).toEqual([true, false]);
  });
});

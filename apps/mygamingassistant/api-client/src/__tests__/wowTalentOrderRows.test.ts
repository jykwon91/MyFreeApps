import { describe, expect, it } from "vitest";
import { talentOrderRows } from "../wow/lib/talents/talentOrderRows";
import type { TalentTree } from "../wow/types/talents/talentTree";

const trees = [
  { id: 1, name: "Arcane", talents: [{ name: "Wand Specialization", icon: 11 }, { name: "Arcane Focus", icon: 12 }] },
  { id: 2, name: "Fire", talents: [{ name: "Improved Fireball", icon: 21 }] },
] as unknown as readonly TalentTree[];

describe("the talent spend order as lines", () => {
  it("is empty for no points", () => {
    expect(talentOrderRows([], trees)).toEqual([]);
  });

  it("puts the first point at level 10 and each later one a level on, naming tree and talent", () => {
    const rows = talentOrderRows([[0, 1], [1, 0], [0, 1]], trees);
    expect(rows.map((row) => [row.level, row.treeName, row.talentName, row.icon])).toEqual([
      [10, "Arcane", "Arcane Focus", 12],
      [11, "Fire", "Improved Fireball", 21],
      [12, "Arcane", "Arcane Focus", 12],
    ]);
  });

  it("marks only the newest point, and gives every line its own index", () => {
    const rows = talentOrderRows([[0, 0], [0, 0]], trees);
    expect(rows.map((row) => [row.index, row.isLast])).toEqual([[0, false], [1, true]]);
  });

  it("names a point whose talent is missing with a question mark and no icon, not a crash", () => {
    expect(talentOrderRows([[5, 9]], trees)[0]).toMatchObject({ treeName: "", talentName: "?", icon: 0 });
    expect(talentOrderRows([[0, 9]], trees)[0]).toMatchObject({ treeName: "Arcane", talentName: "?", icon: 0 });
  });
});

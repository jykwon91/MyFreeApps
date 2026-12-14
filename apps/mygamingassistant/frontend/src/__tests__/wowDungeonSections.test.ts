import { describe, expect, it } from "vitest";
import { DUNGEON_SECTIONS, UNPLACED_SECTION_NAME } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonSections";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { bossesInRunOrder, dungeonSections } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonSections";
import type { DungeonBoss } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonBoss";

const boss = (encounter: number, name: string): DungeonBoss => ({ encounter, name, slug: name.toLowerCase(), loot: null });

describe("dungeon parts", () => {
  it("every boss a part names is one of that dungeon's bosses, and none is in two parts", async () => {
    const { dungeons } = await loadDungeons();
    for (const [instanceId, specs] of Object.entries(DUNGEON_SECTIONS)) {
      const dungeon = dungeons.find((d) => d.instanceId === Number(instanceId));
      expect(dungeon, `instance ${instanceId}`).toBeDefined();
      const encounters = new Set(dungeon?.bosses.map((b) => b.encounter));
      const named = specs.flatMap((spec) => spec.encounters);
      expect(named.filter((e) => !encounters.has(e)), `instance ${instanceId}`).toEqual([]);
      expect(new Set(named).size, `instance ${instanceId}`).toBe(named.length);
    }
  }, 60_000);

  it("places every boss of a split dungeon in a part, except Postmaster Malown of Stratholme", async () => {
    const { dungeons } = await loadDungeons();
    const POSTMASTER_MALOWN = 2798;
    for (const instanceId of Object.keys(DUNGEON_SECTIONS)) {
      const dungeon = dungeons.find((d) => d.instanceId === Number(instanceId));
      const named = new Set(DUNGEON_SECTIONS[Number(instanceId)].flatMap((spec) => spec.encounters));
      const loose = (dungeon?.bosses ?? []).filter((b) => !named.has(b.encounter) && b.encounter !== POSTMASTER_MALOWN);
      expect(loose.map((b) => b.name), `instance ${instanceId}`).toEqual([]);
    }
  }, 60_000);

  it("splits Blackrock Spire into Lower then Upper, and leaves only Postmaster Malown of Stratholme unplaced", async () => {
    const { dungeons } = await loadDungeons();
    const spire = dungeons.find((d) => d.instanceId === 229);
    if (!spire) throw new Error("no Blackrock Spire");
    const parts = dungeonSections(spire);
    expect(parts.map((p) => p.name)).toEqual(["Lower Blackrock Spire", "Upper Blackrock Spire"]);
    expect(parts[0].bosses.map((b) => b.name)).toContain("Overlord Wyrmthalak");
    expect(parts[1].bosses.map((b) => b.name)).toEqual(expect.arrayContaining(["Pyroguard Emberseer", "General Drakkisath"]));

    const strat = dungeons.find((d) => d.instanceId === 329);
    if (!strat) throw new Error("no Stratholme");
    const unplaced = dungeonSections(strat).find((p) => p.name === UNPLACED_SECTION_NAME);
    expect(unplaced?.bosses.map((b) => b.name)).toEqual(["Postmaster Malown"]);
  }, 60_000);

  it("a dungeon that isn't split has no parts and keeps the game's order", async () => {
    const { dungeons } = await loadDungeons();
    const deadmines = dungeons.find((d) => d.slug === "deadmines");
    if (!deadmines) throw new Error("no Deadmines");
    expect(dungeonSections(deadmines)).toEqual([]);
    expect(bossesInRunOrder(deadmines)).toEqual(deadmines.bosses.map((b) => ({ boss: b, section: null })));
  }, 60_000);

  it("puts bosses part by part in the game's order within each, a boss no part names last, and drops empty parts", () => {
    // Blackrock Spire's ids, given out of order and with one the parts don't name.
    const bosses = [boss(3062, "Emberseer"), boss(267, "Omokk"), boss(999999, "Someone new"), boss(275, "Wyrmthalak")];
    expect(bossesInRunOrder({ instanceId: 229, bosses }).map(({ boss: b, section }) => `${section}: ${b.name}`)).toEqual([
      "Lower Blackrock Spire: Omokk",
      "Lower Blackrock Spire: Wyrmthalak",
      "Upper Blackrock Spire: Emberseer",
      `${UNPLACED_SECTION_NAME}: Someone new`,
    ]);
    expect(dungeonSections({ instanceId: 229, bosses: [boss(267, "Omokk")] }).map((p) => p.name)).toEqual(["Lower Blackrock Spire"]);
  });
});

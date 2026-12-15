import { beforeAll, describe, expect, it } from "vitest";
import sourcesJson from "@mygamingassistant/api-client/wow/data/professions/crafting/classic/sources.json";
import { HERBALISM_NODES, HERBALISM_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/gathering/herbalism";
import { MINING_NODES, MINING_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/gathering/mining";
import { createSourceLookup, type RawSourcesFile } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { loadZoneById } from "@mygamingassistant/api-client/wow/gathering/loadZoneById";
import { bandZones } from "@mygamingassistant/api-client/wow/gathering/rankZones";
import { resolveNodes } from "@mygamingassistant/api-client/wow/gathering/resolveNodes";
import { bandNodes } from "@mygamingassistant/api-client/wow/gathering/routeBand";
import type { ResolvedNode } from "@mygamingassistant/api-client/wow/types/gathering/resolvedNode";
import { FACTION, type PlayerFaction, type WorldZone } from "@mygamingassistant/api-client/wow/types/worldMap";

const lookup = createSourceLookup(sourcesJson as unknown as RawSourcesFile);
const herbs = resolveNodes(HERBALISM_NODES, (id) => lookup.reagent(id));
const veins = resolveNodes(MINING_NODES, (id) => lookup.reagent(id));

let zoneById: ReadonlyMap<number, WorldZone>;
beforeAll(async () => {
  zoneById = await loadZoneById();
});

function zonesFor(route: typeof HERBALISM_ROUTE, nodes: readonly ResolvedNode[], skillRange: string, skill: number | null, faction: PlayerFaction) {
  const step = route.find((s) => s.kind === "craft" && s.skill === skillRange);
  if (!step) throw new Error(`no band ${skillRange}`);
  return bandZones({ nodes: bandNodes(step, nodes), skillRange, skill, faction, level: null, zoneById });
}

const herbZones = (skill: number | null, faction: PlayerFaction) => zonesFor(HERBALISM_ROUTE, herbs, "115–170", skill, faction);
const summary = (zones: ReturnType<typeof herbZones>) => zones.map((z) => [z.zoneName, z.count]);
const needs = (zones: ReturnType<typeof herbZones>, zoneName: string) =>
  zones.find((z) => z.zoneName === zoneName)?.nodes.map((n) => [n.name, n.needs]);

describe.each([FACTION.alliance, FACTION.horde])("band zones for the %s", (faction) => {
  it("at Herbalism 115 counts only what you can pick, so Stranglethorn Vale counts its Wild Steelbloom alone", () => {
    const zones = herbZones(115, faction);
    expect(summary(zones)).toEqual([
      ["Arathi Highlands", 139],
      ["Stonetalon Mountains", 93],
      ["Stranglethorn Vale", 52],
    ]);
    expect(needs(zones, "Stranglethorn Vale")).toEqual([
      ["Wild Steelbloom", null],
      ["Kingsblood", 125],
      ["Liferoot", 150],
      ["Fadeleaf", 160],
    ]);
  });

  it("re-ranks as your skill opens more of the band", () => {
    const zones = herbZones(160, faction);
    expect(summary(zones)).toEqual([
      ["Arathi Highlands", 288],
      ["Stranglethorn Vale", 224],
      ["Wetlands", 164],
    ]);
    expect(zones.every((z) => z.nodes.every((n) => n.needs === null))).toBe(true);
  });

  it("uses the band's first skill with no skill typed, or one outside the band", () => {
    const atStart = herbZones(115, faction);
    for (const skill of [null, 1, 170, 300]) expect(summary(herbZones(skill, faction))).toEqual(summary(atStart));
  });

  it("marks what's locked against your own skill, not the one the band is ranked for", () => {
    expect(needs(herbZones(100, faction), "Stonetalon Mountains")).toEqual([
      ["Wild Steelbloom", 115],
      ["Kingsblood", 125],
    ]);
    expect(herbZones(300, faction).every((z) => z.nodes.every((n) => n.needs === null))).toBe(true);
  });

  it("counts the spawn points Copper and Tin share once", () => {
    const westfall = zonesFor(MINING_ROUTE, veins, "65–125", 70, faction);
    const counts = (name: string) => veins.find((v) => v.node.name === name)?.spots ?? [];
    for (const zone of westfall) {
      const busiest = Math.max(...["Copper", "Tin"].map((n) => counts(n).find((s) => s.spot.zoneId === zone.zoneId)?.count ?? 0));
      expect(zone.count, zone.zoneName).toBe(busiest);
    }
  });

  it("counts no rare vein while a common one can be mined", () => {
    for (const zone of zonesFor(MINING_ROUTE, veins, "125–175", 160, faction)) {
      const iron = veins.find((v) => v.node.name === "Iron")?.spots.find((s) => s.spot.zoneId === zone.zoneId);
      expect(zone.count, zone.zoneName).toBe(iron?.count);
    }
  });

  it("leaves a grey vein out of the count", () => {
    for (const zone of zonesFor(MINING_ROUTE, veins, "65–125", 110, faction)) {
      const tin = veins.find((v) => v.node.name === "Tin")?.spots.find((s) => s.spot.zoneId === zone.zoneId);
      expect(zone.count, zone.zoneName).toBe(tin?.count);
    }
  });
});

describe.each([
  ["herbalism", HERBALISM_ROUTE, herbs],
  ["mining", MINING_ROUTE, veins],
] as const)("every %s band", (_name, route, nodes) => {
  it("has zones to show both factions at its first skill", () => {
    for (const step of route) {
      if (step.kind !== "craft") continue;
      for (const faction of [FACTION.alliance, FACTION.horde]) {
        expect(zonesFor(route, nodes, step.skill, null, faction).length, step.skill).toBeGreaterThan(0);
      }
    }
  });
});

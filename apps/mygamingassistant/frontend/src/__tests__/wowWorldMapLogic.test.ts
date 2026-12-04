import { describe, expect, it } from "vitest";
import zonesJson from "@mygamingassistant/api-client/wow/data/worldMap/zones.json";
import travelJson from "@mygamingassistant/api-client/wow/data/worldMap/travel.json";
import servicesJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicServices.json";
import questsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicQuests.json";
import dungeonsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicDungeons.json";
import masksJson from "@mygamingassistant/api-client/wow/data/worldMap/mapMasks.json";
import { parsePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { parseTravelSettings } from "@mygamingassistant/api-client/wow/hooks/useTravelSettings";
import { FACTION, POI_SOURCE } from "@mygamingassistant/api-client/wow/types/worldMap";
import { decodeWorldMap } from "@mygamingassistant/api-client/wow/worldMap/decodeWorldMap";
import { poiRouteEnd } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import { FLIGHT_MODE, planDirections, STEP_KIND, type TravelOptions } from "@mygamingassistant/api-client/wow/worldMap/directions";
import { compassDirection, formatYards, worldToZone, zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { greyLevel, instanceBand, LEVEL_BAND, levelBand, questsFor } from "@mygamingassistant/api-client/wow/worldMap/levels";
import { NEAR_GROUP, sameAreaZoneIds } from "@mygamingassistant/api-client/wow/worldMap/nearest";
import { parseCoords } from "@mygamingassistant/api-client/wow/worldMap/parseCoords";
import { nextWarlockTraining } from "@mygamingassistant/api-client/wow/worldMap/training";
import { mgaWayCommand, wayCommand } from "@mygamingassistant/api-client/wow/worldMap/waypoints";
import { buildWorldMapModel, type WorldMapChoices } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";

const files = {
  zones: zonesJson,
  travel: travelJson,
  services: servicesJson,
  quests: questsJson,
  dungeons: dungeonsJson,
  masks: masksJson,
};
const data = decodeWorldMap(files);

const ELWYNN = 1429;
const STORMWIND = 1453;
const DUROTAR = 1411;
const ORGRIMMAR = 1454;
const ZEPHRAS_ISLE = 2521;

function choices(patch: Partial<WorldMapChoices>): WorldMapChoices {
  return {
    faction: FACTION.alliance,
    classId: "warlock",
    zoneId: ELWYNN,
    level: null,
    position: { x: 42, y: 65 }, // Goldshire
    findFilterId: "class_trainer",
    showAllClasses: false,
    includeOtherFaction: false,
    selectedPoiId: null,
    ...patch,
  };
}

function model(patch: Partial<WorldMapChoices>) {
  const m = buildWorldMapModel(data, choices(patch));
  if (!m) throw new Error("expected a model");
  return m;
}

describe("world map data", () => {
  it("decodes every layer and places every NPC on a known map", () => {
    expect(data.pois.length).toBeGreaterThan(900);
    expect(data.flightNodes.length).toBeGreaterThan(60);
    expect(data.transports.length).toBe(9); // 8 boats/zeppelins + the Deeprun Tram
    for (const poi of data.pois) {
      const zone = data.zoneById.get(poi.zone);
      expect(zone, poi.name).toBeDefined();
      // Classic NPCs never sit on a Forever-only zone's map; the flight masters the flight map adds can.
      if (poi.source === POI_SOURCE.classic) expect(zone?.foreverOnly, poi.name).toBeUndefined();
    }
  });

  it("rejects data with a missing column", () => {
    const broken = { ...servicesJson, columns: servicesJson.columns.filter((c) => c !== "zone") };
    expect(() => decodeWorldMap({ ...files, services: broken })).toThrow(/zone/);
  });

  it("links quest givers to their quests and lists dungeon entrances", () => {
    expect(data.questGivers.length).toBeGreaterThan(1000);
    const willem = data.questGivers.find((g) => g.name === "Deputy Willem");
    expect(willem?.quests?.map((q) => q.title)).toContain("A Threat Within");
    const wc = data.instances.find((i) => i.name === "Wailing Caverns");
    expect(wc).toMatchObject({ zone: 1413, levelMin: 17, requiredLevel: 10 });
    expect(data.poiById.get(wc!.id)).toBe(wc);
  });
});

describe("levels", () => {
  it("colours like the quest log", () => {
    expect(levelBand(20, 14)).toBe(LEVEL_BAND.red);
    expect(levelBand(17, 14)).toBe(LEVEL_BAND.orange);
    expect(levelBand(13, 14)).toBe(LEVEL_BAND.yellow);
    expect(levelBand(10, 14)).toBe(LEVEL_BAND.green);
    expect(levelBand(8, 14)).toBe(LEVEL_BAND.grey);
    expect(greyLevel(60)).toBe(51);
  });

  it("shows quests up to two levels ahead, for your faction and class", () => {
    const quests = [
      { id: 1, title: "Now", minLevel: 10, level: 12, side: FACTION.alliance, classes: [] },
      { id: 2, title: "Soon", minLevel: 12, level: 14, side: FACTION.neutral, classes: [] },
      { id: 3, title: "Later", minLevel: 13, level: 15, side: FACTION.alliance, classes: [] },
      { id: 4, title: "Horde", minLevel: 1, level: 5, side: FACTION.horde, classes: [] },
      { id: 5, title: "Mage only", minLevel: 1, level: 5, side: FACTION.alliance, classes: ["mage"] },
      { id: 6, title: "Warlock only", minLevel: 1, level: 5, side: FACTION.alliance, classes: ["warlock"] },
    ];
    expect(questsFor(quests, FACTION.alliance, "warlock", 10).map((q) => q.title)).toEqual(["Warlock only", "Now", "Soon"]);
    expect(questsFor(quests, FACTION.alliance, "warlock", null)).toHaveLength(4);
  });

  it("marks a dungeon you can't enter yet red", () => {
    expect(instanceBand({ levelMin: 17, requiredLevel: 10 }, 9)).toBe(LEVEL_BAND.red);
    expect(instanceBand({ levelMin: 17, requiredLevel: 10 }, 17)).toBe(LEVEL_BAND.yellow);
    expect(instanceBand({ levelMin: 17, requiredLevel: 10 }, 40)).toBe(LEVEL_BAND.grey);
  });
});

describe("geometry", () => {
  it("round-trips map percent through world yards", () => {
    const zone = data.zoneById.get(ELWYNN)!;
    const back = worldToZone(zone, zoneToWorld(zone, 43.8, 65.9));
    expect(back.x).toBeCloseTo(43.8, 6);
    expect(back.y).toBeCloseTo(65.9, 6);
  });

  it("reads compass directions on the map (up = north, right = east)", () => {
    const zone = data.zoneById.get(ELWYNN)!;
    const centre = zoneToWorld(zone, 50, 50);
    expect(compassDirection(centre, zoneToWorld(zone, 50, 20))).toBe("north");
    expect(compassDirection(centre, zoneToWorld(zone, 80, 50))).toBe("east");
    expect(compassDirection(centre, zoneToWorld(zone, 70, 70))).toBe("south-east");
  });

  it("rounds yards for reading", () => {
    expect(formatYards(348)).toBe("~350 yd");
    expect(formatYards(2412)).toBe("~2,400 yd");
    expect(formatYards(3)).toBe("~10 yd");
  });
});

describe("coordinates and commands", () => {
  it.each([
    ["45.2, 61.8", { x: 45.2, y: 61.8 }],
    ["45.2 61.8", { x: 45.2, y: 61.8 }],
    ["/way 45.2 61.8", { x: 45.2, y: 61.8 }],
    ["/way Elwynn Forest 45.2 61.8", { x: 45.2, y: 61.8, zoneName: "Elwynn Forest" }],
    ["/mga way 1429 44.4 66.2 Maximillian Crowe", { x: 44.4, y: 66.2, zoneId: 1429 }],
  ])("reads %s", (text, expected) => {
    expect(parseCoords(text)).toEqual(expected);
  });

  it.each(["", "hello", "120, 40", "45.2"])("rejects %s", (text) => {
    expect(parseCoords(text)).toBeNull();
  });

  it("builds the addon and /way commands", () => {
    const target = { zoneId: ELWYNN, zoneName: "Elwynn Forest", x: 44.4, y: 66.25, label: "Maximillian\nCrowe" };
    expect(mgaWayCommand(target)).toBe("/mga way 1429 44.4 66.3 Maximillian Crowe");
    expect(wayCommand(target)).toBe("/way Elwynn Forest 44.4 66.3");
  });
});

describe("nearest services", () => {
  it("finds the Goldshire Warlock trainer for an Alliance Warlock in Elwynn", () => {
    const m = model({});
    const trainer = m.hero[0];
    expect(trainer.filter.label).toBe("Warlock trainer");
    expect(trainer.best?.poi.name).toBe("Maximillian Crowe");
    expect(trainer.best?.group).toBe(NEAR_GROUP.sameArea);
    // Warlocks also get the demon trainer row, second.
    expect(m.hero[1].filter.id).toBe("demon_trainer");
  });

  it("finds the Razor Hill trainer for a Horde Warlock in Durotar and never shows Alliance NPCs", () => {
    const m = model({ faction: FACTION.horde, zoneId: DUROTAR, position: { x: 52, y: 42 } });
    expect(m.hero[0].best?.poi.name).toBe("Dhugru Gorelust");
    for (const r of m.findResults) expect(r.poi.faction).not.toBe(FACTION.alliance);
  });

  it("hides other classes' trainers unless asked", () => {
    expect(model({}).findResults.every((r) => r.poi.tag === "warlock")).toBe(true);
    const all = model({ showAllClasses: true }).findResults;
    expect(new Set(all.map((r) => r.poi.tag)).size).toBeGreaterThan(5);
  });

  it("counts Stormwind as the same area as Elwynn Forest", () => {
    expect(sameAreaZoneIds(data.zoneById.get(ELWYNN)!, data.zones).has(STORMWIND)).toBe(true);
  });

  it("lists nearby quests a level 1 Alliance Warlock can take", () => {
    const m = model({ level: 1, position: { x: 48, y: 42 } }); // Northshire Abbey
    expect(m.questGivers[0].ranked.poi.name).toBe("Deputy Willem");
    for (const { quests } of m.questGivers) {
      for (const q of quests) {
        expect(q.minLevel).toBeLessThanOrEqual(3);
        expect(q.side).not.toBe(FACTION.horde);
        if (q.classes.length) expect(q.classes).toContain("warlock");
      }
    }
  });

  it("ranks dungeon entrances nearest first", () => {
    const names = model({}).instances.slice(0, 2).map((r) => r.poi.name);
    expect(names).toContain("Stormwind Stockade");
  });

  it("puts other-continent results last with no distance", () => {
    // Every Alliance Warlock trainer is in the Eastern Kingdoms; flight masters span both continents.
    const results = model({ findFilterId: "flight_master" }).findResults;
    const last = results[results.length - 1];
    expect(last.group).toBe(NEAR_GROUP.otherContinent);
    expect(last.yards).toBeNull();
  });
});

describe("directions", () => {
  function directionsTo(name: string, patch: Partial<WorldMapChoices> = {}, travel?: TravelOptions) {
    const poi = data.pois.find((p) => p.name === name);
    if (!poi) throw new Error(name);
    const m = model({ ...patch, selectedPoiId: poi.id });
    if (!m.selected) throw new Error(`${name} not ranked`);
    return planDirections(m.playerEnd, poiRouteEnd(m.selected), patch.faction ?? FACTION.alliance, data, travel);
  }

  const STORMWIND_FLIGHTS = 2;
  const IRONFORGE_FLIGHTS = 6;
  const THELSAMAR_FLIGHTS = 8;
  const inStormwind = { zoneId: STORMWIND, position: { x: 60, y: 40 } };
  const known = (...ids: number[]): TravelOptions => ({ flights: FLIGHT_MODE.known, knownFlightIds: new Set(ids) });

  it("walks to a trainer in the same zone", () => {
    const d = directionsTo("Maximillian Crowe");
    expect(d?.steps).toHaveLength(1);
    expect(d?.steps[0].kind).toBe(STEP_KIND.walk);
    expect(d?.steps[0].text).toMatch(/^Head (east|north-east|south-east), ~\d+ yd, to Maximillian Crowe — Goldshire, Elwynn Forest/);
  });

  it("flies across a continent", () => {
    const d = directionsTo("Old Man Heming");
    expect(d?.usesFlight).toBe(true);
    expect(d?.steps.map((s) => s.kind)).toContain(STEP_KIND.fly);
    expect(d?.steps[d.steps.length - 1].place.label).toBe("Old Man Heming");
  });

  it("takes a boat to another continent for the Alliance", () => {
    const d = directionsTo("Mirket", { includeOtherFaction: true });
    expect(d?.steps.some((s) => s.kind === STEP_KIND.boat)).toBe(true);
  });

  it("draws a flight along its in-game path, not a straight line", () => {
    const fly = directionsTo("Old Man Heming", inStormwind)?.steps.find((s) => s.kind === STEP_KIND.fly);
    const path = fly?.path ?? [];
    expect(path.length).toBeGreaterThan(5);
    // How far the path strays from the straight line between its ends.
    const [a, b] = [path[0], path[path.length - 1]];
    const chord = Math.hypot(b.wx - a.wx, b.wy - a.wy);
    const stray = Math.max(...path.map((p) => Math.abs((b.wx - a.wx) * (a.wy - p.wy) - (a.wx - p.wx) * (b.wy - a.wy)) / chord));
    expect(stray).toBeGreaterThan(100);
  });

  it("draws a boat crossing the sea from one continent to the other", () => {
    const boat = directionsTo("Mirket", { includeOtherFaction: true })?.steps.find((s) => s.kind === STEP_KIND.boat);
    const path = boat?.path ?? [];
    expect(path.length).toBeGreaterThan(5);
    expect(new Set(path.map((p) => p.continent)).size).toBe(2);
  });

  it("takes a zeppelin between Orgrimmar and Undercity for the Horde", () => {
    const d = directionsTo("Kaal Soulreaper", { faction: FACTION.horde, zoneId: ORGRIMMAR, position: { x: 50, y: 50 } });
    expect(d?.steps.some((s) => s.kind === STEP_KIND.zeppelin)).toBe(true);
  });

  it("takes the Deeprun Tram from Stormwind to Ironforge when not flying", () => {
    const d = directionsTo("Gryth Thurden", inStormwind, { flights: FLIGHT_MODE.none, knownFlightIds: new Set() });
    expect(d?.usesFlight).toBe(false);
    const tram = d?.steps.find((s) => s.kind === STEP_KIND.tram);
    expect(tram?.text).toMatch(/^Take the tram \(Stormwind - Ironforge\) from Deeprun Tram entrance, Stormwind/);
  });

  it("only flies between flight paths you know, and only through ones you know", () => {
    // Stormwind and Thelsamar alone: no flight joins them without Ironforge, so you walk.
    const twoKnown = directionsTo("Innkeeper Hearthstove", inStormwind, known(STORMWIND_FLIGHTS, THELSAMAR_FLIGHTS));
    expect(twoKnown?.usesFlight).toBe(false);
    const viaIronforge = directionsTo(
      "Innkeeper Hearthstove",
      inStormwind,
      known(STORMWIND_FLIGHTS, IRONFORGE_FLIGHTS, THELSAMAR_FLIGHTS),
    );
    // Ironforge known too: the tram to Ironforge, then the flight on to Thelsamar.
    expect(viaIronforge?.steps.find((s) => s.kind === STEP_KIND.fly)?.text).toMatch(/^Fly from Ironforge, Dun Morogh to Thelsamar/);
  });

  it("starts every step with a capital letter", () => {
    const d = directionsTo("Old Man Heming", { zoneId: STORMWIND, position: { x: 71.0, y: 72.9 } });
    expect(d?.steps[0].text).toMatch(/^The flight master at Stormwind/);
    for (const step of d?.steps ?? []) expect(step.text).toMatch(/^[A-Z]/);
  });

  it("says there is no known route off Zephras Isle", () => {
    expect(directionsTo("Maximillian Crowe", { zoneId: ZEPHRAS_ISLE, position: { x: 50, y: 50 } })).toBeNull();
  });
});

describe("player settings", () => {
  it("keeps valid stored settings and drops broken ones", () => {
    const stored = { faction: "H", classId: "warlock", zoneId: DUROTAR, level: 12, position: { x: 52, y: 42 } };
    // Saved before characters were remembered: no characterSlug reads as none.
    expect(parsePlayerSettings(stored)).toEqual({ ...stored, characterSlug: null });
    expect(parsePlayerSettings({ ...stored, characterSlug: "Thrall-Doomhammer" })?.characterSlug).toBe("thrall-doomhammer");
    expect(parsePlayerSettings({ ...stored, faction: "X" })).toBeNull();
    expect(parsePlayerSettings({ ...stored, level: 99 })?.level).toBeNull();
    expect(parsePlayerSettings({ ...stored, position: { x: 500, y: 1 } })?.position).toBeNull();
  });

  it("keeps valid travel settings and drops broken ones", () => {
    expect(parseTravelSettings({ flights: "known", knownFlightIds: [2, 8, 8, "x"] })).toEqual({
      flights: "known",
      knownFlightIds: [2, 8],
    });
    expect(parseTravelSettings({ flights: "teleport", knownFlightIds: [] })).toBeNull();
    expect(parseTravelSettings({ flights: "none" })).toEqual({ flights: "none", knownFlightIds: [] });
  });

  it("hints Warlock training on even levels", () => {
    expect(nextWarlockTraining("warlock", 11)).toBe("Next Warlock training: level 12.");
    expect(nextWarlockTraining("warlock", 12)).toMatch(/Level 12 is a training level.*level 14/);
    expect(nextWarlockTraining("mage", 12)).toBeNull();
  });
});

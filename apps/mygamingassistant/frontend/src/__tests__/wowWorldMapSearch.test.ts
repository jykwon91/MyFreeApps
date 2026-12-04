import { describe, expect, it } from "vitest";
import zonesJson from "@mygamingassistant/api-client/wow/data/worldMap/zones.json";
import travelJson from "@mygamingassistant/api-client/wow/data/worldMap/travel.json";
import servicesJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicServices.json";
import questsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicQuests.json";
import dungeonsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicDungeons.json";
import masksJson from "@mygamingassistant/api-client/wow/data/worldMap/mapMasks.json";
import areasJson from "@mygamingassistant/api-client/wow/data/worldMap/areas.json";
import interiorsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicInteriors.json";
import { CITY_TRAINERS, TOWN_TRAINERS } from "@mygamingassistant/api-client/wow/data/professions/trainers";
import { CRAFTING_RANKS, CRAFTING_TRAINERS, type RankTrainers } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { COOKING_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/cooking";
import { FISHING_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/fishing";
import { milestoneNpc } from "@mygamingassistant/api-client/wow/lib/milestoneNpc";
import { GATHERING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { decodeWorldMap } from "@mygamingassistant/api-client/wow/worldMap/decodeWorldMap";
import { areaLabel } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import { planDirections } from "@mygamingassistant/api-client/wow/worldMap/directions";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { buildPlaces, findPlaces, nearestTown, placeLabel, PLACE_KIND } from "@mygamingassistant/api-client/wow/worldMap/places";
import { commonMapOf, defaultResultCount, fitResults, searchMarkers, viewMapSearch } from "@mygamingassistant/api-client/wow/worldMap/mapSearch";
import { findLinkedPoi, MAX_NPC_RESULTS, searchAllNpcs, searchMap, searchNpcs, type SearchContext } from "@mygamingassistant/api-client/wow/worldMap/search";
import { ENDPOINT_KIND, resolveEndpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { relatedMaps, resolveWhere, WHERE_RESULT } from "@mygamingassistant/api-client/wow/worldMap/where";

const data = decodeWorldMap({
  zones: zonesJson,
  travel: travelJson,
  services: servicesJson,
  quests: questsJson,
  dungeons: dungeonsJson,
  masks: masksJson,
  areas: areasJson,
  interiors: interiorsJson,
});
const places = buildPlaces(data);

const ELWYNN = 1429;
const STORMWIND = 1453;
const ORGRIMMAR = 1454;

function zone(id: number) {
  const z = data.zoneById.get(id);
  if (!z) throw new Error(`no zone ${id}`);
  return z;
}

const inGoldshire = { zone: zone(ELWYNN), world: zoneToWorld(zone(ELWYNN), 42, 65) };

describe("NPC search", () => {
  it("finds an NPC by part of their name", () => {
    const [first] = searchNpcs("ryback", data, { faction: FACTION.alliance, player: null });
    expect(first.poi.name).toBe("Stephen Ryback");
    expect(first.zone.id).toBe(STORMWIND);
  });

  it("finds NPCs by what they are and where, in any word order", () => {
    const hits = searchNpcs("cooking trainer stormwind", data, { faction: FACTION.alliance, player: null });
    expect(hits.map((h) => h.poi.name)).toContain("Stephen Ryback");
    expect(searchNpcs("stormwind cooking", data, { faction: FACTION.alliance, player: null })[0].poi.name).toBe(
      "Stephen Ryback",
    );
  });

  it("finds plain vendors too, by name or what they sell", () => {
    const [heming] = searchNpcs("Old Man Heming", data, { faction: FACTION.alliance, player: null });
    expect(heming.poi.name).toBe("Old Man Heming");
    expect(heming.zone.name).toBe("Stranglethorn Vale");
    const [khara] = searchNpcs("fishing supplies loch modan", data, { faction: FACTION.alliance, player: null });
    expect(khara.poi).toMatchObject({ name: "Khara Deepwater", subkind: "vendor" });
  });

  it("puts your faction's NPCs before the other faction's", () => {
    const hits = searchNpcs("flight master", data, { faction: FACTION.horde, player: null });
    expect(hits[0].poi.faction).not.toBe(FACTION.alliance);
  });

  it("puts the nearest first when you've said where you are", () => {
    const hits = searchNpcs("innkeeper", data, { faction: FACTION.alliance, player: inGoldshire });
    expect(hits[0].poi.subzone).toBe("Goldshire");
  });

  it("shows an NPC once even when they also give quests", () => {
    const hits = searchNpcs("Maximillian Crowe", data, { faction: FACTION.alliance, player: null });
    expect(hits).toHaveLength(1);
  });

  it("ignores case, apostrophes and accents, and finds nothing for nonsense", () => {
    expect(searchNpcs("LAUTIKI", data, { faction: FACTION.horde, player: null })[0].poi.name).toBe("Lau'Tiki");
    expect(searchNpcs("zzqqxx", data, { faction: FACTION.alliance, player: null })).toEqual([]);
    expect(searchNpcs("   ", data, { faction: FACTION.alliance, player: null })).toEqual([]);
  });

  it("asks \"did you mean\" for a misspelt name, with that spelling's results", () => {
    const alliance = { faction: FACTION.alliance, player: null };
    const briar = searchMap("briarthron", data, places, alliance);
    expect(briar.didYouMean).toBe("Briarthorn");
    expect(briar.npcs[0].poi.name).toBe("Briarthorn");
    const targorr = searchMap("tagorr", data, places, alliance);
    expect(targorr.didYouMean).toBe("targorr");
    expect(targorr.npcs[0].boss).toBe("Targorr the Dread");
  });

  it("finds a dungeon by what players call it", () => {
    const alliance = { faction: FACTION.alliance, player: null };
    for (const q of ["stockade", "the stockade", "stocks", "Stormwind Stockade"]) {
      expect(searchNpcs(q, data, alliance)[0].poi.name, q).toBe("Stormwind Stockade");
    }
    expect(searchNpcs("vc", data, alliance)[0].poi.name).toBe("Deadmines");
    expect(searchNpcs("the deadmines", data, alliance)[0].poi.name).toBe("Deadmines");
    expect(searchNpcs("sfk", data, alliance)[0].poi.name).toBe("Shadowfang Keep");
  });

  it("finds a dungeon by one of its bosses, and says which", () => {
    const [stockade] = searchNpcs("targorr", data, { faction: FACTION.alliance, player: null });
    expect(stockade).toMatchObject({ byName: true, boss: "Targorr the Dread" });
    expect(stockade.poi.name).toBe("Stormwind Stockade");
    const [deadmines] = searchNpcs("van cleef", data, { faction: FACTION.alliance, player: null });
    expect(deadmines.poi.name).toBe("Deadmines");
    // Searched by the dungeon's own name, no boss is named.
    expect(searchNpcs("deadmines", data, { faction: FACTION.alliance, player: null })[0].boss).toBeUndefined();
  });

  it("reads ?npc= as a creature id, else a map result id", () => {
    expect(findLinkedPoi("5482", data)?.name).toBe("Stephen Ryback");
    const anyPoi = data.pois[0];
    expect(findLinkedPoi(anyPoi.id, data)).toBe(anyPoi);
    expect(findLinkedPoi("999999999", data)).toBeUndefined();
  });
});

describe("Show all on the map", () => {
  const alliance = { faction: FACTION.alliance, player: null };
  const EASTERN_KINGDOMS = 1415;

  it('"warlock trainer" finds every warlock trainer — not demon trainers, and not capped', () => {
    const hits = searchAllNpcs("warlock trainer", data, alliance);
    expect(hits.length).toBeGreaterThan(MAX_NPC_RESULTS);
    expect(hits.every((h) => h.poi.title === "Warlock Trainer")).toBe(true);
    expect(hits.map((h) => h.poi.name)).toEqual(expect.arrayContaining(["Maximillian Crowe", "Demisette Cloyce", "Briarthorn"]));
    expect(hits.some((h) => !h.byName)).toBe(true);
    // One word still finds everything a warlock needs, demon trainers too.
    expect(searchAllNpcs("warlock", data, alliance).some((h) => h.poi.title === "Demon Trainer")).toBe(true);
  });

  it("the suggestions stay short, the show-all list has every match", () => {
    const results = searchMap("flight master", data, places, alliance);
    expect(results.npcs).toHaveLength(MAX_NPC_RESULTS);
    expect(results.allNpcs.length).toBeGreaterThan(30);
  });

  it("shows your side by default, counts the other faction's, and fits the map to them all", () => {
    const search = { query: "warlock trainer", hits: searchAllNpcs("warlock trainer", data, alliance) };
    const view = viewMapSearch(search, data, FACTION.alliance, null, false);
    expect(view.results.every((r) => r.poi.faction !== FACTION.horde)).toBe(true);
    expect(view.otherFactionCount).toBeGreaterThan(0);
    expect(view.results.length + view.otherFactionCount).toBe(search.hits.length);
    expect(defaultResultCount(search.hits, FACTION.alliance)).toBe(view.results.length);
    // Alliance warlock trainers are all in the Eastern Kingdoms: zoom out to that continent, a marker each.
    const fit = fitResults(data, view.results);
    expect(fit?.mapId).toBe(EASTERN_KINGDOMS);
    expect(fit?.points).toHaveLength(view.results.length);
    expect(searchMarkers(view.results)).toHaveLength(view.results.length);

    const everyone = viewMapSearch(search, data, FACTION.alliance, null, true);
    expect(everyone.results).toHaveLength(search.hits.length);
    expect(fitResults(data, everyone.results)?.mapId).toBe(data.worldMapId);
  });

  it("nearest first once you've said where you are; by continent and zone before", () => {
    const search = { query: "warlock trainer", hits: searchAllNpcs("warlock trainer", data, alliance) };
    const near = viewMapSearch(search, data, FACTION.alliance, inGoldshire, false);
    expect(near.results[0].poi.name).toBe("Maximillian Crowe");
    expect(near.results[0].yards).not.toBeNull();
    const unmeasured = viewMapSearch(search, data, FACTION.alliance, null, false);
    expect(unmeasured.results.every((r) => r.yards === null)).toBe(true);
    const zones = unmeasured.results.map((r) => r.zone.name);
    expect(zones).toEqual([...zones].sort((a, b) => a.localeCompare(b)));
  });

  it("only the other faction's match: shows those rather than nothing", () => {
    const hits = searchAllNpcs("orgrimmar flight master", data, alliance);
    expect(hits.length).toBeGreaterThan(0);
    const view = viewMapSearch({ query: "orgrimmar flight master", hits }, data, FACTION.alliance, null, false);
    expect(view.results).toHaveLength(hits.length);
    expect(view.otherFactionCount).toBe(0);
  });

  it("the common map is the zone, the continent or Azeroth", () => {
    expect(commonMapOf(data, [STORMWIND])).toBe(STORMWIND);
    expect(commonMapOf(data, [STORMWIND, ELWYNN])).toBe(EASTERN_KINGDOMS);
    expect(commonMapOf(data, [STORMWIND, ORGRIMMAR])).toBe(data.worldMapId);
  });
});

describe("a kind of NPC in a zone", () => {
  const alliance = { faction: FACTION.alliance, player: null };
  const horde = { faction: FACTION.horde, player: null };
  const HYJAL = 2482;
  const names = (query: string, context: SearchContext = alliance) => searchAllNpcs(query, data, context).map((h) => h.poi.name);

  it.each([
    "flight master mount hyjal",
    "flight master in mount hyjal",
    "mount hyjal flight master",
    "hyjal flight path",
    "flight path in hyjal",
    "hyjal fp",
    "flight masters near mount hyjal",
  ])('"%s" finds both Mount Hyjal flight masters', (query) => {
    const hits = searchAllNpcs(query, data, alliance);
    expect(hits.map((h) => h.poi.name).sort()).toEqual(["Summit of Eternity", "Tainted Foothills"]);
    expect(hits.every((h) => h.zone.id === HYJAL && h.poi.subkind === "flight_master")).toBe(true);
    expect(hits.map((h) => h.poi.subzone).sort()).toEqual(["Dae'gun", "Felblood Scar"]);
  });

  it("a flight point the NPC table lacks sits where the flight map puts it, and is neutral", () => {
    const summit = searchAllNpcs("flight master hyjal", data, alliance).find((h) => h.poi.subzone === "Dae'gun");
    expect(summit?.poi).toMatchObject({ x: 68.6, y: 44.1, faction: "N", source: "game_files" });
    expect(names("flight master hyjal", horde)).toHaveLength(2);
  });

  it("one flight master in a zone is the only hit; a partial zone name works", () => {
    expect(names("flight master tainted foothills")).toEqual(["Tainted Foothills"]);
    expect(names("flightmaster hyjal")).toHaveLength(2);
  });

  it("a Classic zone works the same way, with the NPC table's own people", () => {
    expect(names("innkeeper feralas").sort()).toEqual(["Innkeeper Greul", "Innkeeper Shyria"]);
    expect(names("innkeeper in feralas").sort()).toEqual(names("feralas innkeeper").sort());
    expect(names("warlock trainer stormwind")).toEqual(expect.arrayContaining(["Demisette Cloyce", "Sandahl", "Ursula Deline"]));
  });

  it("a Horde-only flight master is not the Alliance's first answer, but still found when it is the only one", () => {
    const tarren = searchAllNpcs("flight master tarren mill", data, alliance);
    expect(tarren).toHaveLength(1);
    expect(tarren[0].poi.faction).toBe("H");
    expect(searchAllNpcs("flight master", data, alliance)[0].poi.faction).not.toBe("H");
  });

  it("never reuses a Classic flight master: each flight point is one NPC", () => {
    const stormwind = searchAllNpcs("flight master elwynn", data, alliance);
    expect(stormwind.every((h) => h.poi.source === "classic")).toBe(true);
    expect(searchAllNpcs("flight master", data, alliance)).toHaveLength(data.pois.filter((p) => p.subkind === "flight_master").length);
  });

  it("the search box suggests them and offers all on the map", () => {
    const results = searchMap("flight master mount hyjal", data, places, alliance);
    expect(results.npcs).toHaveLength(2);
    expect(results.allNpcs).toHaveLength(2);
    expect(results.didYouMean).toBeUndefined();
  });
});

describe("places", () => {
  it("knows zones, capitals, their districts and towns", () => {
    const names = places.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["Elwynn Forest", "Stormwind City", "Old Town", "Goldshire"]));
    const oldTown = places.find((p) => p.name === "Old Town");
    expect(oldTown).toMatchObject({ kind: PLACE_KIND.district, zoneId: STORMWIND, spot: null });
    const goldshire = places.find((p) => p.name === "Goldshire");
    expect(goldshire?.zoneId).toBe(ELWYNN);
    expect(goldshire?.spot?.x).toBeGreaterThan(38);
    expect(goldshire?.spot?.x).toBeLessThan(48);
  });

  it("matches common names and short forms", () => {
    expect(findPlaces("stormwind city", places)[0].zoneId).toBe(STORMWIND);
    expect(findPlaces("Stormwind", places)[0].zoneId).toBe(STORMWIND);
    expect(findPlaces("sw", places)[0].zoneId).toBe(STORMWIND);
    expect(findPlaces("org", places)[0].zoneId).toBe(ORGRIMMAR);
    expect(placeLabel(findPlaces("goldshire", places)[0])).toBe("Goldshire, Elwynn Forest");
  });

  it("suggests the right spelling when nothing matches, like a web search", () => {
    const TIRISFAL = 1420;
    const horde = { faction: FACTION.horde, player: null };
    const tirisfal = searchMap("tristfal glades", data, places, horde);
    expect(tirisfal.didYouMean).toBe("Tirisfal Glades");
    expect(tirisfal.places[0]).toMatchObject({ name: "Tirisfal Glades", zoneId: TIRISFAL });
    expect(searchMap("tristfal", data, places, horde).places[0].zoneId).toBe(TIRISFAL);
    expect(searchMap("stranglethron", data, places, horde).didYouMean).toBe("Stranglethorn");
    expect(searchMap("goldshrie", data, places, horde).didYouMean).toBe("Goldshire");
    // Spelt right (or half typed): no suggestion.
    expect(searchMap("tirisfal", data, places, horde).didYouMean).toBeUndefined();
    expect(searchMap("tiris", data, places, horde).didYouMean).toBeUndefined();
    // Short words must be spelt right; gibberish gets nothing.
    expect(searchMap("orx", data, places, horde)).toMatchObject({ npcs: [], places: [] });
    expect(searchMap("qwxzvbnm", data, places, horde).didYouMean).toBeUndefined();
  });

  it("finds buildings and named areas no NPC stands in", () => {
    const WETLANDS = 1437;
    const [tavern] = findPlaces("deepwater tavern", places);
    expect(tavern).toMatchObject({ name: "Deepwater Tavern", kind: PLACE_KIND.building, zoneId: WETLANDS, town: "Menethil Harbor" });
    // Helbrek, the tavern's innkeeper, stands at about 10.7, 60.9.
    expect(tavern.spot?.x).toBeCloseTo(10.7, 0);
    expect(tavern.spot?.y).toBeCloseTo(60.9, 0);
    expect(placeLabel(tavern)).toBe("Deepwater Tavern, Menethil Harbor, Wetlands");
    expect(findPlaces("tavern menethil", places)[0].name).toBe("Deepwater Tavern");
    expect(findPlaces("menethil keep", places)[0]).toMatchObject({ zoneId: WETLANDS });
    // A town the NPCs already name stays one place, a town.
    expect(places.filter((p) => p.name === "Goldshire" && p.zoneId === ELWYNN).map((p) => p.kind)).toEqual([PLACE_KIND.town]);
    expect(resolveWhere("Deepwater Tavern", data, places, null)).toMatchObject({
      kind: WHERE_RESULT.set,
      zoneId: WETLANDS,
      approximate: false,
    });
    // A route ends on the tavern's floor, labelled with its town.
    const end = resolveEndpoint({ kind: ENDPOINT_KIND.place, placeId: tavern.id }, data, places, FACTION.alliance);
    expect(end).toMatchObject({ title: "Deepwater Tavern, Menethil Harbor, Wetlands", note: "Routing to Deepwater Tavern.", pinpoint: true });
    expect(end?.route.place.subzone).toBe("Menethil Harbor");
    expect(end?.route.world.z).toBe(tavern.z);
  });

  it("names the town a spot is near", () => {
    expect(nearestTown(places, ELWYNN, 42.5, 65.5)?.name).toBe("Goldshire");
    expect(nearestTown(places, ELWYNN, 90, 5)).toBeNull();
  });
});

describe("where are you?", () => {
  it("a capital's name opens its map, measured from the middle", () => {
    expect(resolveWhere("stormwind city", data, places, null)).toMatchObject({
      kind: WHERE_RESULT.set,
      zoneId: STORMWIND,
      position: null,
    });
  });

  it("a town's name puts you at the middle of town, marked approximate", () => {
    const result = resolveWhere("Goldshire", data, places, null);
    expect(result).toMatchObject({ kind: WHERE_RESULT.set, zoneId: ELWYNN, approximate: true });
  });

  it("what the minimap shows — a district plus coordinates — picks the city's map", () => {
    expect(resolveWhere("Old Town 78.4, 53.2", data, places, ELWYNN)).toMatchObject({
      kind: WHERE_RESULT.set,
      zoneId: STORMWIND,
      position: { x: 78.4, y: 53.2 },
      approximate: false,
    });
  });

  it("bare coordinates go on the zone already picked, and need one", () => {
    expect(resolveWhere("42.1, 65.9", data, places, ELWYNN)).toMatchObject({
      kind: WHERE_RESULT.set,
      zoneId: ELWYNN,
      position: { x: 42.1, y: 65.9 },
      onCurrentZone: true,
    });
    const result = resolveWhere("42.1, 65.9", data, places, null);
    expect(result.kind).toBe(WHERE_RESULT.error);
  });

  it("still reads /way commands", () => {
    expect(resolveWhere("/way Elwynn Forest 42 65", data, places, null)).toMatchObject({
      kind: WHERE_RESULT.set,
      zoneId: ELWYNN,
      position: { x: 42, y: 65 },
    });
  });

  it("asks which one when a name fits several places, and explains a miss", () => {
    const result = resolveWhere("valley", data, places, null);
    expect(result.kind).toBe(WHERE_RESULT.choose);
    if (result.kind === WHERE_RESULT.choose) expect(result.options.length).toBe(6);
    expect(resolveWhere("ironforge", data, places, null)).toMatchObject({ kind: WHERE_RESULT.set, zoneId: 1455 });
    const miss = resolveWhere("Narnia", data, places, null);
    expect(miss.kind).toBe(WHERE_RESULT.error);
    if (miss.kind === WHERE_RESULT.error) expect(miss.message).toMatch(/Couldn't find "Narnia"/);
    expect(resolveWhere("Goldshire 150, 20", data, places, null).kind).toBe(WHERE_RESULT.error);
  });

  it("offers the capital sharing a zone's ground, and back", () => {
    expect(relatedMaps(zone(ELWYNN), data).map((z) => z.id)).toEqual([STORMWIND]);
    expect(relatedMaps(zone(STORMWIND), data).map((z) => z.id)).toEqual([ELWYNN]);
  });
});

describe("directions text", () => {
  it("keeps coordinates out of every step but the last", () => {
    const target = data.pois.find((p) => p.npcId === 5482);
    if (!target) throw new Error("no Ryback");
    const start = { world: inGoldshire.world, place: { label: "you", zoneId: ELWYNN, zoneName: "Elwynn Forest", subzone: "", x: 42, y: 65 } };
    const end = {
      world: zoneToWorld(zone(STORMWIND), target.x, target.y),
      place: { label: target.name, zoneId: STORMWIND, zoneName: "Stormwind City", subzone: "", x: target.x, y: target.y },
    };
    const directions = planDirections(start, end, FACTION.alliance, data);
    const steps = directions?.steps ?? [];
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps.slice(0, -1)) expect(step.text).not.toMatch(/\(\d+\.\d, \d+\.\d\)/);
    expect(steps[steps.length - 1].text).toMatch(/\(78\.2, 53\.1\)$/);
  });
});

/** The NPCs a rank-up names: everyone who trains it, the book's vendors or the quest's givers. */
function rankNpcs(trainers: RankTrainers): readonly TrainerNpc[] {
  if (trainers.kind === "list") return Object.values(trainers.trainers).flat();
  if (trainers.kind === "book") return Object.values(trainers.vendors);
  if (trainers.kind === "quest") return Object.values(trainers.givers);
  return [];
}

describe("Profession trainers link to the map", () => {
  const trainers = [
    ...CITY_TRAINERS.flatMap((c) => [c.cooking, c.fishing]),
    ...Object.values(TOWN_TRAINERS).flatMap((t) => [...t.cooking, ...t.fishing]),
    ...[...Object.values(CRAFTING_TRAINERS), ...Object.values(GATHERING_GUIDES).map((g) => g.trainers)].flatMap((t) => [
      ...Object.values(t.cities).flatMap((cities) => cities.map((c) => c.npc)),
      ...Object.values(t.towns).flat(),
    ]),
    ...Object.values(CRAFTING_RANKS)
      .flat()
      .flatMap((r) => rankNpcs(r.trainers)),
    ...[...COOKING_ROUTE, ...FISHING_ROUTE].flatMap((step) =>
      step.kind === "milestone" ? [milestoneNpc(step, "A"), milestoneNpc(step, "H")].filter((n) => n !== null) : [],
    ),
  ];

  it("gives every rank-up quest from an NPC who offers it on the World Map", () => {
    const quests = Object.values(CRAFTING_RANKS)
      .flat()
      .flatMap((r) => (r.trainers.kind === "quest" ? [r.trainers] : []));
    expect(quests.length).toBeGreaterThan(0);
    for (const quest of quests) {
      for (const giver of Object.values(quest.givers)) {
        const offered = data.questGivers.filter((p) => p.npcId === giver.npcId).flatMap((p) => p.quests ?? []);
        expect(offered.map((q) => q.title)).toContain(quest.quest);
      }
    }
  });

  it.each(trainers.map((t) => [t.name, t] as const))("%s is on the World Map where the page says", (_name, trainer) => {
    const poi = findLinkedPoi(String(trainer.npcId), data);
    expect(poi?.name).toBe(trainer.name);
    if (!poi) return;
    expect(areaLabel(poi, zone(poi.zone))).toBe(trainer.where);
    expect(poi.x).toBeCloseTo(trainer.x, 1);
    expect(poi.y).toBeCloseTo(trainer.y, 1);
  });

  it("links the Artisan Enchanting trainer to the Uldaman entrance", () => {
    for (const rank of Object.values(CRAFTING_RANKS).flat()) {
      if (rank.trainers.kind !== "dungeon") continue;
      const id = new URL(rank.trainers.dungeonLink, "https://x").searchParams.get("npc") ?? "";
      expect(findLinkedPoi(id, data)?.name).toBe(rank.trainers.dungeon);
    }
  });
});

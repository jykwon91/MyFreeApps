/**
 * Turn the generator's compact JSON (column lists + row arrays, written by
 * `backend/scripts/wow_world_map/build.py`) into typed World Map data.
 *
 * Rows are read by column NAME, so a reordered column can't silently shift
 * every field. Any shape problem throws — the page shows its error state
 * rather than a half-wrong map.
 */
import { isServiceKind } from "../data/worldMap/serviceKinds";
import {
  CREATURE_SUBKIND,
  FACTION,
  INSTANCE_KIND,
  MAP_KIND,
  POI_KIND,
  POI_SOURCE,
  QUEST_GIVER_KIND,
  VEHICLE,
  type FlightNode,
  type NamedArea,
  type InstanceKind,
  type MapMask,
  type MapPoi,
  type MapRegion,
  type MapView,
  type QuestGiverKind,
  type QuestInfo,
  type Transport,
  type WorldPoint,
  type TransportStop,
  type Vehicle,
  type WorldMapData,
  type WorldZone,
} from "../types/worldMap";
import { flightMasterPois } from "./flightMasterPois";
import { fail, list, num, record, str, faction, type Row } from "./decodeValues";
import { decodeZone } from "./decodeZone";
import { decodeInteriors, type InteriorsFile } from "./interiors";

/** Reads row fields by column name. */
function columnReader(columns: unknown, what: string) {
  const names = list(columns, `${what} columns`).map((c) => str(c, `${what} column`));
  return (row: Row, name: string): unknown => {
    const index = names.indexOf(name);
    if (index < 0) fail(`${what} has no "${name}" column`);
    return row[index];
  };
}

function rect(value: unknown, what: string): readonly [number, number, number, number] {
  const r = list(value, what).map((v) => num(v, what));
  if (r.length !== 4) fail(`${what} needs 4 numbers`);
  return [r[0], r[1], r[2], r[3]];
}

/** The zoom-out tree: the world map (drawing each continent in its own region) + every zone map. */
function decodeMapTree(raw: unknown, zones: readonly WorldZone[]): { maps: Map<number, MapView>; worldMapId: number } {
  const w = record(raw, "world map");
  const worldMapId = num(w.id, "world map id");
  const regions: MapRegion[] = list(w.regions, "world regions").map((r) => {
    const region = record(r, "world region");
    return {
      continent: num(region.continent, "region continent"),
      ui: rect(region.ui, "region ui"),
      bounds: rect(region.bounds, "region bounds"),
    };
  });
  const maps = new Map<number, MapView>([
    [worldMapId, { id: worldMapId, name: str(w.name, "world map name"), kind: MAP_KIND.world, parent: null, regions, zone: null }],
  ]);
  for (const zone of zones) {
    maps.set(zone.id, {
      id: zone.id,
      name: zone.name,
      kind: zone.kind,
      parent: zone.parent,
      regions: [{ continent: zone.continent, ui: [0, 0, 1, 1], bounds: zone.bounds }],
      zone,
    });
  }
  for (const map of maps.values()) {
    if (map.parent !== null && !maps.has(map.parent)) fail(`${map.name} has an unknown parent map`);
  }
  return { maps, worldMapId };
}

function decodeMasks(raw: unknown): Map<number, MapMask> {
  const payload = record(raw, "map masks");
  const width = num(payload.width, "mask width");
  const height = num(payload.height, "mask height");
  const masks = new Map<number, MapMask>();
  for (const [id, packed] of Object.entries(record(payload.masks, "masks"))) {
    const binary = atob(str(packed, "mask"));
    const bits = new Uint8Array(width * height);
    for (let i = 0; i < bits.length; i++) {
      bits[i] = (binary.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    }
    masks.set(Number(id), { width, height, bits });
  }
  return masks;
}

function decodeServices(raw: unknown): MapPoi[] {
  const payload = record(raw, "services");
  const col = columnReader(payload.columns, "services");
  return list(payload.rows, "services rows").map((r) => {
    const row = list(r, "service row");
    const subkind = col(row, "subkind");
    if (!isServiceKind(subkind)) fail(`unknown service type ${String(subkind)}`);
    const guid = num(col(row, "guid"), "service guid");
    return {
      id: `classic-${guid}`,
      kind: POI_KIND.service,
      subkind,
      tag: str(col(row, "tag"), "service tag"),
      name: str(col(row, "name"), "service name"),
      title: str(col(row, "title"), "service title"),
      zone: num(col(row, "zone"), "service zone"),
      subzone: str(col(row, "subzone"), "service subzone"),
      x: num(col(row, "x"), "service x"),
      y: num(col(row, "y"), "service y"),
      z: num(col(row, "z"), "service z"),
      faction: faction(col(row, "faction"), "service"),
      source: POI_SOURCE.classic,
      npcId: num(col(row, "npcId"), "service npc id"),
    };
  });
}

/** How many numbers one spot takes in a creature row's `spots`: zone, sub-zone index, x, y. */
const CREATURE_SPOT_WIDTH = 4;

/** `classicCreatures.json`: one POI per spot, `creature-<npc id>-<n>`, so a creature with several spots has them all. */
export function decodeCreatures(raw: unknown): MapPoi[] {
  const payload = record(raw, "creatures");
  const col = columnReader(payload.columns, "creatures");
  const subzones = list(payload.subzones, "creature subzones").map((s) => str(s, "creature subzone"));
  return list(payload.rows, "creature rows").flatMap((r) => {
    const row = list(r, "creature row");
    const npcId = num(col(row, "npcId"), "creature npc id");
    const spots = list(col(row, "spots"), "creature spots");
    if (spots.length % CREATURE_SPOT_WIDTH !== 0) fail(`creature ${npcId} has a spot with missing numbers`);
    const common = {
      kind: POI_KIND.creature,
      subkind: CREATURE_SUBKIND,
      tag: "",
      name: str(col(row, "name"), "creature name"),
      title: str(col(row, "title"), "creature title"),
      faction: faction(col(row, "side"), "creature"),
      source: POI_SOURCE.classic,
      npcId,
      levelMin: num(col(row, "levelMin"), "creature min level"),
      levelMax: num(col(row, "levelMax"), "creature max level"),
    } as const;
    return Array.from({ length: spots.length / CREATURE_SPOT_WIDTH }, (_, n): MapPoi => {
      const at = n * CREATURE_SPOT_WIDTH;
      const subzone = subzones[num(spots[at + 1], "creature subzone index")];
      if (subzone === undefined) fail(`creature ${npcId} names a sub-zone that is not listed`);
      return {
        ...common,
        id: `creature-${npcId}-${n}`,
        zone: num(spots[at], "creature zone"),
        subzone,
        x: num(spots[at + 2], "creature x"),
        y: num(spots[at + 3], "creature y"),
      };
    });
  });
}

/** The data with the creatures added (and findable by id). */
export function withCreatures(data: WorldMapData, raw: unknown): WorldMapData {
  const creatures = decodeCreatures(raw);
  return { ...data, creatures, poiById: new Map([...data.poiById, ...creatures.map((p): [string, MapPoi] => [p.id, p])]) };
}

function decodeQuest(raw: unknown, col: ReturnType<typeof columnReader>): QuestInfo {
  const row = list(raw, "quest");
  const classes = str(col(row, "classes"), "quest classes");
  return {
    id: num(col(row, "id"), "quest id"),
    title: str(col(row, "title"), "quest title"),
    minLevel: num(col(row, "minLevel"), "quest min level"),
    level: num(col(row, "level"), "quest level"),
    side: faction(col(row, "side"), "quest"),
    classes: classes ? classes.split(",") : [],
  };
}

export function decodeQuestGivers(raw: unknown): MapPoi[] {
  const payload = record(raw, "quests");
  const questCol = columnReader(payload.questColumns, "quests");
  const quests = new Map<number, QuestInfo>();
  for (const q of list(payload.quests, "quests")) {
    const quest = decodeQuest(q, questCol);
    quests.set(quest.id, quest);
  }
  const col = columnReader(payload.giverColumns, "quest givers");
  return list(payload.givers, "quest givers").map((r) => {
    const row = list(r, "quest giver");
    const type = col(row, "type");
    const subkind: QuestGiverKind | undefined = Object.values(QUEST_GIVER_KIND).find((k) => k === type);
    if (!subkind) fail(`unknown quest giver type ${String(type)}`);
    const offered = list(col(row, "quests"), "giver quests").map((id) => {
      const quest = quests.get(num(id, "giver quest id"));
      if (!quest) fail(`quest giver lists unknown quest ${String(id)}`);
      return quest;
    });
    return {
      id: `classic-q${subkind === QUEST_GIVER_KIND.npc ? "n" : "o"}-${num(col(row, "guid"), "giver guid")}`,
      kind: POI_KIND.questGiver,
      subkind,
      tag: "",
      name: str(col(row, "name"), "giver name"),
      title: "",
      zone: num(col(row, "zone"), "giver zone"),
      subzone: str(col(row, "subzone"), "giver subzone"),
      x: num(col(row, "x"), "giver x"),
      y: num(col(row, "y"), "giver y"),
      z: num(col(row, "z"), "giver z"),
      faction: faction(col(row, "faction"), "quest giver"),
      source: POI_SOURCE.classic,
      npcId: subkind === QUEST_GIVER_KIND.npc ? num(col(row, "entry"), "giver entry") : undefined,
      quests: offered,
    };
  });
}

function decodeInstances(raw: unknown): MapPoi[] {
  const payload = record(raw, "dungeons");
  const col = columnReader(payload.columns, "dungeons");
  return list(payload.rows, "dungeon rows").map((r) => {
    const row = list(r, "dungeon row");
    const type = col(row, "type");
    const subkind: InstanceKind | undefined = Object.values(INSTANCE_KIND).find((k) => k === type);
    if (!subkind) fail(`unknown instance type ${String(type)}`);
    return {
      id: `classic-i-${num(col(row, "trigger"), "dungeon trigger")}`,
      kind: POI_KIND.instance,
      subkind,
      tag: String(num(col(row, "instance"), "dungeon instance")),
      name: str(col(row, "name"), "dungeon name"),
      title: str(col(row, "wing"), "dungeon wing"),
      zone: num(col(row, "zone"), "dungeon zone"),
      subzone: str(col(row, "subzone"), "dungeon subzone"),
      x: num(col(row, "x"), "dungeon x"),
      y: num(col(row, "y"), "dungeon y"),
      z: num(col(row, "z"), "dungeon z"),
      faction: FACTION.neutral,
      source: POI_SOURCE.classic,
      levelMin: num(col(row, "minLevel"), "dungeon min level"),
      levelMax: num(col(row, "maxLevel"), "dungeon max level"),
      requiredLevel: num(col(row, "requiredLevel"), "dungeon required level"),
    };
  });
}

/** Each dungeon's boss names, from the interiors file (keyed by instance map id, as the dungeon's tag). */
function withBosses(instances: MapPoi[], raw: unknown): MapPoi[] {
  if (raw === undefined) return instances;
  const interiors = decodeInteriors(raw as InteriorsFile);
  return instances.map((poi) => {
    const bosses = interiors.get(Number(poi.tag))?.bosses.map((b) => b.name);
    return bosses?.length ? { ...poi, bosses } : poi;
  });
}

export function decodeTravel(raw: unknown): Pick<WorldMapData, "flightNodes" | "flightEdges" | "flightPaths" | "transports"> {
  const payload = record(raw, "travel");
  const nodeCol = columnReader(payload.nodeColumns, "flight nodes");
  const flightNodes: FlightNode[] = list(payload.nodes, "flight nodes").map((r) => {
    const row = list(r, "flight node");
    const continent = num(nodeCol(row, "continent"), "node continent");
    return {
      id: num(nodeCol(row, "id"), "node id"),
      name: str(nodeCol(row, "name"), "node name"),
      continent,
      world: { continent, wx: num(nodeCol(row, "worldX"), "node x"), wy: num(nodeCol(row, "worldY"), "node y") },
      faction: faction(nodeCol(row, "faction"), "flight node"),
      zone: num(nodeCol(row, "zone"), "node zone"),
      subzone: str(nodeCol(row, "subzone"), "node subzone"),
      x: num(nodeCol(row, "x"), "node map x"),
      y: num(nodeCol(row, "y"), "node map y"),
    };
  });
  const flightEdges = list(payload.edges, "flight edges").map((e) => {
    const pair = list(e, "flight edge");
    return [num(pair[0], "edge from"), num(pair[1], "edge to")] as const;
  });
  const continentOf = new Map(flightNodes.map((n) => [n.id, n.continent]));
  const flightPaths = new Map<string, WorldPoint[]>();
  list(payload.edgePaths, "flight paths").forEach((p, i) => {
    const [from, to] = flightEdges[i] ?? fail(`flight path ${i} has no edge`);
    const continent = continentOf.get(from) ?? fail(`flight path ${i} starts off every node`);
    const flat = list(p, "flight path").map((v) => num(v, "flight path point"));
    const points: WorldPoint[] = [];
    for (let k = 0; k + 1 < flat.length; k += 2) points.push({ continent, wx: flat[k], wy: flat[k + 1] });
    flightPaths.set(`${from}>${to}`, points);
  });
  const stopCol = columnReader(payload.stopColumns, "transport stops");
  const transports: Transport[] = list(payload.transports, "transports").map((t) => {
    const tr = record(t, "transport");
    const vehicle: Vehicle | undefined = Object.values(VEHICLE).find((v) => v === tr.vehicle);
    if (!vehicle) fail(`transport ${String(tr.id)} has an unknown vehicle`);
    const stops: TransportStop[] = list(tr.stops, "transport stops").map((s) => {
      const row = list(s, "transport stop");
      const continent = num(stopCol(row, "continent"), "stop continent");
      return {
        label: str(stopCol(row, "label"), "stop label"),
        world: { continent, wx: num(stopCol(row, "worldX"), "stop x"), wy: num(stopCol(row, "worldY"), "stop y") },
        zone: num(stopCol(row, "zone"), "stop zone"),
        subzone: str(stopCol(row, "subzone"), "stop subzone"),
        x: num(stopCol(row, "x"), "stop map x"),
        y: num(stopCol(row, "y"), "stop map y"),
      };
    });
    const flat = tr.path === undefined ? [] : list(tr.path, "transport path").map((v) => num(v, "transport path point"));
    const path: WorldPoint[] = [];
    for (let k = 0; k + 2 < flat.length; k += 3) path.push({ continent: flat[k], wx: flat[k + 1], wy: flat[k + 2] });
    const stopAt = tr.stopAt === undefined ? [] : list(tr.stopAt, "transport stop indexes").map((v) => num(v, "stop index"));
    return {
      id: num(tr.id, "transport id"),
      name: str(tr.name, "transport name"),
      vehicle,
      faction: faction(tr.faction, "transport"),
      stops,
      path,
      stopAt,
    };
  });
  return { flightNodes, flightEdges, flightPaths, transports };
}

/** The generator's JSON files, as imported. */
function decodeAreas(raw: unknown): NamedArea[] {
  if (raw === undefined) return [];
  const payload = record(raw, "areas");
  const col = columnReader(payload.columns, "areas");
  return list(payload.rows, "area rows").map((r) => {
    const row = list(r, "area row");
    return {
      name: str(col(row, "name"), "area name"),
      zone: num(col(row, "zone"), "area zone"),
      x: num(col(row, "x"), "area x"),
      y: num(col(row, "y"), "area y"),
      z: num(col(row, "z"), "area z"),
      indoor: num(col(row, "indoor"), "area indoor") === 1,
    };
  });
}

export interface WorldMapFiles {
  zones: unknown;
  travel: unknown;
  services: unknown;
  quests: unknown;
  dungeons: unknown;
  masks: unknown;
  /** `areas.json`; left out, the search knows no buildings. */
  areas?: unknown;
  /** `classicInteriors.json`; left out, a boss's name doesn't find its dungeon. */
  interiors?: unknown;
}

export function decodeWorldMap(files: WorldMapFiles): WorldMapData {
  const zonesPayload = record(files.zones, "zones file");
  const zones = list(zonesPayload.zones, "zones").map(decodeZone);
  const { maps, worldMapId } = decodeMapTree(zonesPayload.world, zones);
  const continents = record(zonesPayload.continents, "continents");
  const continentNames = new Map<number, string>(
    Object.entries(continents).map(([id, name]) => [Number(id), str(name, "continent name")]),
  );
  const travel = decodeTravel(files.travel);
  const services = decodeServices(files.services);
  const pois = [...services, ...flightMasterPois(travel.flightNodes, services, new Map(zones.map((z) => [z.id, z.name])))];
  const questGivers = decodeQuestGivers(files.quests);
  const instances = withBosses(decodeInstances(files.dungeons), files.interiors);
  return {
    zones,
    zoneById: new Map(zones.map((z) => [z.id, z])),
    maps,
    worldMapId,
    masks: decodeMasks(files.masks),
    continentNames,
    pois,
    questGivers,
    instances,
    creatures: [],
    poiById: new Map([...pois, ...questGivers, ...instances].map((p) => [p.id, p])),
    ...travel,
    areas: decodeAreas(files.areas),
  };
}

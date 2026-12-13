import { createInstanceDropDecoder } from "./instanceDropDecode";
import { questSideFor, toSide } from "../lib/npcs/npcSides";
import { createSpotDecoder, type SourceCell } from "./spotDecode";
import type { InstanceDrop } from "../types/itemPages/instanceDrop";
import type { RawInstanceDrop } from "../types/itemPages/rawInstanceDrop";
import type { Faction } from "../types/worldMap";
import { GATHER_SKILL, MOB_KIND, type GatherSkill } from "../types/recipeSources";
import type {
  ContainerDrop,
  DisenchantFrom,
  DisenchantSource,
  DropMob,
  DropSource,
  ItemSources,
  MobKind,
  ObjectSpot,
  QuestGiver,
  RankBook,
  QuestSource,
  SkinningSource,
  VendorSpot,
} from "../types/recipeSources";

/**
 * Decodes the compact "where does it come from" files written by
 * `scripts/wow_food/recipe_sources.py` (cmangos classic-db, GPL-3.0 — Classic
 * values that may differ in Forever). The food pages and the crafting guides
 * each ship their own file in this shape.
 */

type Row = readonly SourceCell[];

export interface RawSources {
  vendors?: Row[];
  /** Copper; only when someone sells it. */
  price?: number;
  quests?: number[];
  drop?: { world: boolean; levels: number[]; mobs: Row[]; more: number; zones: number[] };
  skinning?: { levels: number[]; zones: number[]; mobs?: Row[] };
  fishing?: string[];
  containers?: string[];
  /** `[name, count, zone, subzone, x, y, gather, skill]` — gather "herbalism" / "mining" / "". */
  objectSpots?: Row[];
  containerDrops?: [string, NonNullable<RawSources["drop"]>][];
  /** Dungeon / raid mobs that drop it (the item pages and the crafting file). */
  instance?: RawInstanceDrop;
}

/** A rank's book as the food file stores it: its sources plus item id and name. */
export type RawRankBook = RawSources & { id: number; name: string };

export interface RawSourcesFile {
  source: string;
  zones: Record<string, string>;
  /** Zone id -> "alliance" / "horde" / "contested". */
  territory?: Record<string, string>;
  quests: Record<string, Row>;
  recipes: Record<string, RawSources>;
  reagents: Record<string, RawSources>;
  /** Item id -> `[minLevel, maxLevel, chance, mostlyFrom, fromBlue]` (the crafting file only). */
  disenchant?: Record<string, Row>;
  /** A rank's book (Expert Cookbook) by guide — the food file only. */
  books?: Record<string, RawRankBook>;
  /** Instance map id -> `[name, type, minLevel, maxLevel, requiredLevel, zone, x, y]` (the crafting file only). */
  instances?: Record<string, Row>;
}

export interface SourceLookup {
  /** e.g. "cmangos/classic-db@ec4f596…". */
  source: string;
  /** Where to get the recipe keyed by `id` (a food id, or a Pattern / Formula item id). */
  recipe(id: number): ItemSources;
  /** Dungeon / raid mobs that drop the recipe item keyed by `id`, in the file's order (best chance first). */
  recipeInstanceDrops(id: number): InstanceDrop[];
  /** Where to get a reagent. */
  reagent(itemId: number): ItemSources;
  /** A quest the file lists (a specialization quest), with its givers. */
  quest(id: number): QuestSource | null;
  /** The rank's book a guide (cooking / fishing) has to buy, with where it's sold; null when the file has none. */
  book(guide: string): RankBook | null;
}

const MOB_KINDS: readonly string[] = Object.values(MOB_KIND);

/** The data's "kind" column; anything unknown (or missing, in older rows) is a mob to farm. */
function mobKind(value: unknown): MobKind {
  return MOB_KINDS.includes(String(value)) ? (String(value) as MobKind) : MOB_KIND.farm;
}

function isGatherSkill(value: unknown): value is GatherSkill {
  return value === GATHER_SKILL.herbalism || value === GATHER_SKILL.mining;
}

/** The object spot's gather columns: a herb / ore node, or null for a clam or crate anyone opens. */
function gatherOf(skill: unknown, level: unknown): ObjectSpot["gather"] {
  return isGatherSkill(skill) ? { skill, level: Number(level) } : null;
}

export function createSourceLookup(raw: RawSourcesFile): SourceLookup {
  const { zoneName, spotAt } = createSpotDecoder(raw.zones, raw.territory);
  const instanceDrops = createInstanceDropDecoder(raw.instances ?? {}, spotAt);

  function vendor(r: Row): VendorSpot {
    const [npcId, name, title, zoneId, subzone, x, y, faction, stock, restockMinutes] = r;
    return {
      npcId: Number(npcId),
      name: String(name),
      title: String(title),
      zoneId: Number(zoneId),
      zoneName: zoneName(Number(zoneId)),
      subzone: String(subzone),
      x: Number(x),
      y: Number(y),
      faction: faction as Faction,
      limited: Number(stock) > 0,
      stock: Number(stock),
      restockMinutes: Number(restockMinutes),
    };
  }

  function giver(r: Row): QuestGiver {
    const [kind, , name, zoneId, subzone, x, y, side] = r;
    return {
      kind: kind === "object" ? "object" : "npc",
      name: String(name),
      side: toSide(side),
      zoneId: Number(zoneId),
      zoneName: zoneName(Number(zoneId)),
      subzone: String(subzone ?? ""),
      x: Number(x),
      y: Number(y),
    };
  }

  function quest(id: number): QuestSource | null {
    const row = raw.quests[String(id)];
    if (!row) return null;
    const [, title, level, side, rawGivers] = row;
    const givers = (rawGivers as unknown as Row[]).map(giver);
    return {
      id,
      title: String(title),
      level: Number(level),
      side: questSideFor(side as Faction, givers),
      givers,
    };
  }

  function mob(r: Row): DropMob {
    const [name, minLevel, maxLevel, chance, zoneId, subzone, x, y, kind] = r;
    return {
      name: String(name),
      minLevel: Number(minLevel),
      maxLevel: Number(maxLevel),
      chance: Number(chance),
      spot: spotAt(zoneId, subzone, x, y),
      kind: mobKind(kind),
    };
  }

  function objectSpot(r: Row): ObjectSpot | null {
    const [name, count, zoneId, subzone, x, y, gather, skill] = r;
    const spot = spotAt(zoneId, subzone, x, y);
    return spot ? { name: String(name), count: Number(count), spot, gather: gatherOf(gather, skill) } : null;
  }

  function drop(d: RawSources["drop"]): DropSource | null {
    if (!d) return null;
    return {
      world: d.world,
      levels: [d.levels[0], d.levels[1]],
      mobs: d.mobs.map(mob),
      more: d.more,
      zones: d.zones.map(zoneName).filter(Boolean),
    };
  }

  function skinning(s: RawSources["skinning"]): SkinningSource | null {
    if (!s) return null;
    return { levels: [s.levels[0], s.levels[1]], zones: s.zones.map(zoneName).filter(Boolean), mobs: (s.mobs ?? []).map(mob) };
  }

  function disenchant(itemId: number): DisenchantSource | null {
    const row = raw.disenchant?.[String(itemId)];
    if (!row) return null;
    const [minLevel, maxLevel, chance, mostlyFrom, fromBlue] = row;
    return {
      minLevel: Number(minLevel),
      maxLevel: Number(maxLevel),
      chance: Number(chance),
      mostlyFrom: (mostlyFrom ?? null) as DisenchantFrom | null,
      fromBlue: Boolean(fromBlue),
    };
  }

  function decode(r: RawSources | undefined, itemId: number | null): ItemSources {
    return {
      vendors: (r?.vendors ?? []).map(vendor),
      price: r?.price ? r.price : null,
      quests: (r?.quests ?? []).map(quest).filter((q): q is QuestSource => q !== null),
      drop: drop(r?.drop),
      skinning: skinning(r?.skinning),
      disenchant: itemId === null ? null : disenchant(itemId),
      fishing: r?.fishing ?? [],
      containers: r?.containers ?? [],
      objectSpots: (r?.objectSpots ?? []).map(objectSpot).filter((s): s is ObjectSpot => s !== null),
      containerDrops: (r?.containerDrops ?? []).flatMap(([name, d]): ContainerDrop[] => {
        const decoded = drop(d);
        return decoded ? [{ name, drop: decoded }] : [];
      }),
    };
  }

  return {
    source: raw.source,
    recipe: (id) => decode(raw.recipes[String(id)], null),
    recipeInstanceDrops: (id) => instanceDrops(raw.recipes[String(id)]?.instance),
    reagent: (itemId) => decode(raw.reagents[String(itemId)], itemId),
    quest,
    book: (guide) => {
      const b = raw.books?.[guide];
      return b ? { itemId: b.id, name: b.name, sources: decode(b, null) } : null;
    },
  };
}

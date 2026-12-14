import { LEVELING_SPEC_ID, roleFor, type SpecRole, type WowClassId } from "../data/classes";
import type { StatWeights } from "../data/weights/statWeights";
import {
  CLOSE_SCORE_PCT,
  PRE_RAID_LEVEL,
  TOP_ITEMS_PER_SLOT,
} from "../data/gear/gearPageConfig";
import { GEAR_SLOT_GROUPS } from "../data/gear/gearSlotGroups";
import type { ItemQuality } from "../data/itemSlots";
import { NO_FACTS } from "./decodeGearData";
import { availableFrom, isAvailabilityEstimated } from "./gearAvailability";
import { canEquip, groupUsable, questOpenTo } from "./gearFilters";
import { withEquipStats } from "./withEquipStats";
import { isUnlistedQuest } from "../lib/preBis/itemWays";
import { lacksProfession, lacksSkill } from "../lib/professions/skillRequirement";
import { fromClientData } from "../lib/toCompareItem";
import { resolveWeights } from "../scoring/resolveWeights";
import { scoreItem } from "../scoring/scoreItem";
import type { ClientItem } from "../types/clientItem";
import type { NextGearUpgrade } from "../types/nextGearUpgrade";
import type { GearData } from "../types/gearData";
import type { GearRanking } from "../types/gearRanking";
import type { GearSettings } from "../types/gearSettings";
import type { GearSlotResult } from "../types/gearSlotResult";
import type { ProfessionSkill } from "../types/professionSkill";
import type { RankedGearItem } from "../types/rankedGearItem";

const PERCENT = 100;
/** Unknown-source items at these qualities and level 60 may be raid loot (listed apart). */
const RAID_LIKE_QUALITIES: ReadonlySet<ItemQuality> = new Set(["epic", "legendary", "artifact"]);
/** Scores within this factor of each other are "close": too near to call with approximate weights. */
const CLOSE_FACTOR = 1 + CLOSE_SCORE_PCT / PERCENT;

/** Scored, obtainable items for one class — before they're put in slot cards. */
export interface Candidate extends Omit<RankedGearItem, "pctOfBest" | "availableFrom"> {
  availableFrom: number | null;
}

/**
 * Sort key: a known-source item keeps its score; an item with no known source
 * counts as CLOSE_SCORE_PCT percent lower. So it only ranks above a known one
 * when it scores more than that much higher. One number per item, so the
 * order is consistent.
 */
export function effectiveScore(item: Pick<RankedGearItem, "score" | "sources">): number {
  return item.sources.length > 0 ? item.score : item.score / CLOSE_FACTOR;
}

export function compareRanked(a: Candidate, b: Candidate): number {
  return (
    effectiveScore(b) - effectiveScore(a) ||
    b.score - a.score ||
    (a.availableFrom ?? PRE_RAID_LEVEL) - (b.availableFrom ?? PRE_RAID_LEVEL) ||
    a.item.id - b.item.id
  );
}

/** The weights the Best gear page scores a class and spec with. */
export function scorerWeights(settings: Pick<GearSettings, "classId" | "specId">, leveling: boolean): StatWeights {
  const specId = leveling ? LEVELING_SPEC_ID : settings.specId;
  const { weights } = resolveWeights({
    classId: settings.classId,
    specId,
    bracket: leveling ? "leveling" : "level60",
    currentHitPct: null,
  });
  return weights;
}

export function scorer(settings: Pick<GearSettings, "classId" | "specId">, leveling: boolean): (item: ClientItem, build: string) => number {
  const specId = leveling ? LEVELING_SPEC_ID : settings.specId;
  return weightsScorer(scorerWeights(settings, leveling), roleFor(settings.classId, specId));
}

/** A scorer for weights already picked (e.g. the guild's PvP weights). */
export function weightsScorer(weights: StatWeights, role: SpecRole): (item: ClientItem, build: string) => number {
  const ctx = { weights, role, currentHitPct: null };
  return (item, build) => scoreItem(fromClientData(String(item.id), item, build), ctx).total;
}

export type ItemScorer = (item: ClientItem, build: string) => number;

/** Items a player of this class and faction could get, scored — before slot and level checks. */
export function candidates(
  items: readonly ClientItem[],
  data: GearData,
  settings: GearSettings,
  score: (item: ClientItem, build: string) => number,
): Candidate[] {
  const out: Candidate[] = [];
  for (const listed of items) {
    if (listed.randomSuffix || data.unobtainable.has(listed.id)) continue;
    const item = withEquipStats(listed, data.equipStats);
    if (item.classes !== null && !item.classes.includes(settings.classId)) continue;
    const facts = data.facts.get(item.id) ?? NO_FACTS;
    if (facts.pvp && !settings.includePvp) continue;
    if (facts.side !== null && facts.side !== settings.faction) continue;
    const all = data.sources.get(item.id) ?? [];
    const sources = all.filter((s) => !isUnlistedQuest(s) && questOpenTo(s, settings.classId, settings.faction));
    if (all.length > 0 && sources.length === 0) continue;
    const total = score(item, data.clientBuild);
    if (total <= 0) continue;
    out.push({
      item,
      score: total,
      sources,
      facts,
      availableFrom: availableFrom(item, sources),
      availableFromEstimated: isAvailabilityEstimated(item, sources),
    });
  }
  return out;
}

/** Percent of the card's top pick (the first, already sorted) — over 100 when the close rule put it lower. */
function withPct(list: readonly Candidate[], fallbackLevel: number, best = list[0]?.score ?? 0): RankedGearItem[] {
  return list.map((c) => ({
    ...c,
    availableFrom: c.availableFrom ?? fallbackLevel,
    pctOfBest: best > 0 ? Math.round((c.score / best) * PERCENT) : PERCENT,
  }));
}

/** The next upgrade's percent is against the best score you can wear now. */
function upgradeOver(next: Candidate, bar: number, level: number): NextGearUpgrade {
  const pctOfBest = bar > 0 ? Math.round((next.score / bar) * PERCENT) : null;
  return { ...next, availableFrom: next.availableFrom ?? level, pctOfBest };
}

function equippable(classId: WowClassId, list: readonly Candidate[], groupIndex: number, level: (c: Candidate) => number) {
  const group = GEAR_SLOT_GROUPS[groupIndex];
  return list.filter((c) => canEquip(c.item, group, classId, level(c)));
}

/**
 * Level 60: top items per card; unknown-source epics are listed apart (may be raid loot).
 * PvP gear is never one of those: its source is PvP, and it only shows when PvP is on.
 */
export function rankPreRaid(
  items: readonly ClientItem[],
  data: GearData,
  settings: GearSettings,
  score: ItemScorer = scorer(settings, false),
  perSlot: number = TOP_ITEMS_PER_SLOT,
): GearRanking {
  const pool = candidates(items, data, settings, score);
  const slots: GearSlotResult[] = [];
  GEAR_SLOT_GROUPS.forEach((group, index) => {
    if (!groupUsable(group, settings.classId)) return;
    const usable = equippable(settings.classId, pool, index, () => PRE_RAID_LEVEL);
    const isUnknownEpic = (c: Candidate) =>
      c.sources.length === 0 &&
      !c.facts.pvp &&
      RAID_LIKE_QUALITIES.has(c.item.quality) &&
      c.item.requiredLevel >= PRE_RAID_LEVEL;
    const ranked = usable.filter((c) => !isUnknownEpic(c)).sort(compareRanked).slice(0, perSlot);
    const epics = usable.filter(isUnknownEpic).sort(compareRanked).slice(0, perSlot);
    slots.push({
      group,
      top: withPct(ranked, PRE_RAID_LEVEL),
      nextUpgrade: null,
      unknownEpics: withPct(epics, PRE_RAID_LEVEL, ranked[0]?.score ?? 0),
    });
  });
  return { slots, unknownLevelCount: 0 };
}

/**
 * Leveling: the best items you can wear now, and the first better one later. The later one is never
 * one that needs a profession `skills` doesn't have (their skill can still be raised by then).
 */
export function rankLeveling(
  items: readonly ClientItem[],
  data: GearData,
  settings: GearSettings,
  level: number,
  score: ItemScorer = scorer(settings, true),
  skills: readonly ProfessionSkill[] | null = null,
): GearRanking {
  const all = candidates(items, data, settings, score);
  const pool = all.filter((c) => c.availableFrom !== null);
  const slots: GearSlotResult[] = [];
  const unknownLevel = new Set<number>();
  GEAR_SLOT_GROUPS.forEach((group, index) => {
    if (!groupUsable(group, settings.classId)) return;
    for (const c of all) {
      if (c.availableFrom === null && canEquip(c.item, group, settings.classId, PRE_RAID_LEVEL)) {
        unknownLevel.add(c.item.id);
      }
    }
    const atLevel = (c: Candidate) => Math.max(level, c.availableFrom ?? level);
    const usable = equippable(settings.classId, pool, index, atLevel);
    const now = usable.filter((c) => (c.availableFrom ?? 0) <= level).sort(compareRanked);
    const top = now.slice(0, TOP_ITEMS_PER_SLOT);
    // Not the first row's: the close rule can list a higher score second. What they're known not to be able
    // to equip doesn't set the score the next one has to beat.
    const bar = Math.max(0, ...now.filter((c) => !lacksSkill(c.facts.requires, skills)).map((c) => c.score));
    const later = usable
      .filter((c) => (c.availableFrom ?? 0) > level && c.score > bar * CLOSE_FACTOR && !lacksProfession(c.facts.requires, skills))
      .sort((a, b) => (a.availableFrom ?? 0) - (b.availableFrom ?? 0) || compareRanked(a, b));
    const next = later[0] ?? null;
    slots.push({
      group,
      top: withPct(top, level),
      nextUpgrade: next ? upgradeOver(next, bar, level) : null,
      unknownEpics: [],
    });
  });
  return { slots, unknownLevelCount: unknownLevel.size };
}

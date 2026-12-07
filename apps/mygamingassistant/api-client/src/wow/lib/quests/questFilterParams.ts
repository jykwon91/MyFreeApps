import { FACTION, type Faction } from "../../types/worldMap";
import type { QuestFilter } from "../../types/quests/questFilter";

export const DEFAULT_QUEST_FILTER: QuestFilter = {
  q: "",
  zoneId: null,
  side: null,
  minLevel: null,
  maxLevel: null,
  isNew: false,
  seenInGame: false,
};

const SIDES: readonly Faction[] = [FACTION.alliance, FACTION.horde, FACTION.neutral];

/** Reads the quest filter from URL search params. */
export function parseQuestFilter(params: URLSearchParams): QuestFilter {
  const q = params.get("q") ?? "";
  const rawZone = params.get("zone");
  const zoneId = rawZone !== null ? (Number.isFinite(Number(rawZone)) ? Number(rawZone) : null) : null;
  const side = SIDES.find((s) => s === params.get("side")) ?? null;
  const rawMin = params.get("min");
  const rawMax = params.get("max");
  const minLevel = rawMin !== null && Number.isFinite(Number(rawMin)) ? Number(rawMin) : null;
  const maxLevel = rawMax !== null && Number.isFinite(Number(rawMax)) ? Number(rawMax) : null;
  const isNew = params.get("new") === "1";
  const seenInGame = params.get("seen") === "1";
  return { q, zoneId, side, minLevel, maxLevel, isNew, seenInGame };
}

function setOrDelete(params: URLSearchParams, key: string, value: string | null): void {
  if (value) params.set(key, value);
  else params.delete(key);
}

/** The filter written onto a copy of `base` (other params stay), leaving out whatever is at its default. */
export function writeQuestFilter(filter: QuestFilter, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const p = new URLSearchParams(base);
  setOrDelete(p, "q", filter.q);
  setOrDelete(p, "zone", filter.zoneId === null ? null : String(filter.zoneId));
  setOrDelete(p, "side", filter.side);
  setOrDelete(p, "min", filter.minLevel === null ? null : String(filter.minLevel));
  setOrDelete(p, "max", filter.maxLevel === null ? null : String(filter.maxLevel));
  setOrDelete(p, "new", filter.isNew ? "1" : null);
  setOrDelete(p, "seen", filter.seenInGame ? "1" : null);
  return p;
}

import { findClass, findSpec, firstSpec } from "@/games/wow-forever/data/classes";
import { GEAR_VIEW, isGearView } from "@/games/wow-forever/data/gear/gearViews";
import { MAX_LEVEL, playerLevel } from "@/games/wow-forever/data/levelCap";
import type { GearSettings } from "@/games/wow-forever/types/gearSettings";
import { FACTION, type PlayerFaction } from "@/games/wow-forever/types/worldMap";

export const GEAR_SETTINGS_STORAGE_KEY = "mga.wowForever.gear.settings.v1";

/** URL query keys for each setting. */
export const GEAR_URL_PARAMS = { classId: "class", specId: "spec", level: "lvl", faction: "faction", view: "view", includePvp: "pvp" } as const;

export const DEFAULT_GEAR_SETTINGS: GearSettings = {
  classId: "warlock",
  specId: firstSpec("warlock"),
  level: null,
  faction: FACTION.alliance,
  view: GEAR_VIEW.leveling,
  includePvp: false,
};

function levelFrom(raw: unknown): number | null {
  const n = typeof raw === "string" ? Number(raw) : raw;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_LEVEL) return null;
  return playerLevel(n);
}

function factionFrom(raw: unknown, fallback: PlayerFaction): PlayerFaction {
  if (raw === FACTION.alliance || raw === FACTION.horde) return raw;
  return fallback;
}

function boolFrom(raw: unknown, fallback: boolean): boolean {
  if (raw === true || raw === "1") return true;
  if (raw === false || raw === "0") return false;
  return fallback;
}

/** Accept a stored or URL value field by field, falling back per field. A spec that isn't the class's becomes its first. */
export function parseGearSettings(raw: Record<string, unknown>, fallback: GearSettings): GearSettings {
  const cls = typeof raw.classId === "string" ? findClass(raw.classId) : undefined;
  const classId = cls?.id ?? fallback.classId;
  const specSource = cls ? raw.specId : (raw.specId ?? fallback.specId);
  const specId = typeof specSource === "string" && findSpec(classId, specSource) ? specSource : firstSpec(classId);
  return {
    classId,
    specId,
    level: raw.level === undefined ? fallback.level : levelFrom(raw.level),
    faction: factionFrom(raw.faction, fallback.faction),
    view: typeof raw.view === "string" && isGearView(raw.view) ? raw.view : fallback.view,
    includePvp: boolFrom(raw.includePvp, fallback.includePvp),
  };
}

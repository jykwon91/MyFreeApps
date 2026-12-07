import { useSyncExternalStore } from "react";
import { findClass, type WowClassId } from "../data/classes";
import { MAX_LEVEL, playerLevel } from "../data/levelCap";
import { characterSlugFromName } from "../lib/character/characterSlug";
import { createStoredListeners } from "../lib/platform/createStoredListeners";
import { createStoredValue } from "../lib/platform/createStoredValue";
import { PLAYER_OVERRIDE_FIELDS } from "../data/character/playerOverrideFields";
import type { PlayerOverrideField } from "../types/character/playerOverrideField";
import { FACTION, type PlayerFaction } from "../types/worldMap";

export const PLAYER_SETTINGS_STORAGE_KEY = "mga.wowForever.worldMap.player.v1";
/** Which of faction / class / level the player typed over the selected character's own. */
export const PLAYER_OVERRIDES_STORAGE_KEY = "mga.wowForever.worldMap.playerOverrides.v1";

/** Who the player is and where they stand. Remembered between visits. */
export interface PlayerSettings {
  faction: PlayerFaction;
  classId: WowClassId;
  zoneId: number | null;
  level: number | null;
  /** Map percent on `zoneId`; null = the middle of the zone until they say otherwise. */
  position: { x: number; y: number } | null;
  /** The character the player set MGA's pages to (its Blizzard slug); the Auction house compares items with its gear. */
  characterSlug: string | null;
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  faction: FACTION.alliance,
  classId: "warlock",
  zoneId: null,
  level: null,
  position: null,
  characterSlug: null,
};

function isPercent(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100;
}

/** Accept a stored value only if every field is still valid. */
export function parsePlayerSettings(raw: unknown): PlayerSettings | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const faction = [FACTION.alliance, FACTION.horde].find((f) => f === r.faction);
  const cls = typeof r.classId === "string" ? findClass(r.classId) : undefined;
  if (!faction || !cls) return null;
  let zoneId: number | null = null;
  if (typeof r.zoneId === "number" && Number.isInteger(r.zoneId)) zoneId = r.zoneId;
  let level: number | null = null;
  if (typeof r.level === "number" && Number.isInteger(r.level) && r.level >= 1 && r.level <= MAX_LEVEL) level = playerLevel(r.level);
  let position: PlayerSettings["position"] = null;
  const p = r.position as Record<string, unknown> | null | undefined;
  if (zoneId !== null && p && isPercent(p.x) && isPercent(p.y)) position = { x: p.x, y: p.y };
  // Absent in values saved before characters could be remembered: that reads as "none".
  const characterSlug = typeof r.characterSlug === "string" ? characterSlugFromName(r.characterSlug) : null;
  return { faction, classId: cls.id, zoneId, level, position, characterSlug };
}

// One store for every caller, so a change on one part of a page (the auction
// house's faction switch) reaches every other part (the prices it shows).
const stored = createStoredValue(PLAYER_SETTINGS_STORAGE_KEY, parsePlayerSettings, DEFAULT_PLAYER_SETTINGS);
const listeners = createStoredListeners([PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]);

function parseOverrides(raw: unknown): PlayerOverrideField[] | null {
  if (!Array.isArray(raw)) return null;
  return PLAYER_OVERRIDE_FIELDS.filter((field) => raw.includes(field));
}

const NO_OVERRIDES: readonly PlayerOverrideField[] = [];
const storedOverrides = createStoredValue(PLAYER_OVERRIDES_STORAGE_KEY, parseOverrides, NO_OVERRIDES);

/** The fields the player typed over the selected character's own (empty with no character). */
export function usePlayerOverrides(): readonly PlayerOverrideField[] {
  return useSyncExternalStore(listeners.subscribe, storedOverrides.read);
}

/**
 * A patch naming a character (`characterSlug`) selects it: its values replace every override.
 * Any other change to faction / class / level is the player typing over the selected character.
 */
function trackOverrides(prev: PlayerSettings, patch: Partial<PlayerSettings>): void {
  if (patch.characterSlug !== undefined) {
    if (storedOverrides.read().length > 0) storedOverrides.write(NO_OVERRIDES);
    return;
  }
  if (prev.characterSlug === null) return;
  const current = storedOverrides.read();
  const merged = PLAYER_OVERRIDE_FIELDS.filter(
    (field) => current.includes(field) || (patch[field] !== undefined && patch[field] !== prev[field]),
  );
  if (merged.length !== current.length) storedOverrides.write(merged);
}

function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  const prev = stored.read();
  trackOverrides(prev, patch);
  writeSettings(prev, patch);
}

type CharacterView = Pick<PlayerSettings, PlayerOverrideField | "characterSlug">;

const viewOf = ({ faction, classId, level, characterSlug }: PlayerSettings): CharacterView => ({ faction, classId, level, characterSlug });

function sameView(a: CharacterView, b: CharacterView): boolean {
  return a.faction === b.faction && a.classId === b.classId && a.level === b.level && a.characterSlug === b.characterSlug;
}

/**
 * Stops MGA's pages using the selected character: they no longer follow it, and nothing typed over its values is
 * marked as typed over any more. The faction, class and level now saved stay, so no page changes under the player.
 * What it returns puts back exactly what was there (the character, its values and what was typed over), and does
 * nothing once anything has changed since: a character used again or another picked, a faction, class or level typed.
 */
export function stopUsingSelectedCharacter(): () => void {
  const before = viewOf(stored.read());
  const overrides = storedOverrides.read();
  updatePlayerSettings({ characterSlug: null });
  const after = viewOf(stored.read());
  return () => {
    const prev = stored.read();
    if (!sameView(viewOf(prev), after)) return;
    storedOverrides.write(overrides);
    writeSettings(prev, before);
  };
}

/**
 * The selected character's current faction / class / level, for the fields the player hasn't typed over.
 * Ignored when `wanted` is for another character than the selected one.
 */
export function followCharacterSettings(wanted: Pick<PlayerSettings, PlayerOverrideField | "characterSlug">): void {
  const prev = stored.read();
  if (prev.characterSlug === null || prev.characterSlug !== wanted.characterSlug) return;
  const overridden = storedOverrides.read();
  const patch: Partial<PlayerSettings> = {};
  for (const field of PLAYER_OVERRIDE_FIELDS) {
    if (!overridden.includes(field) && prev[field] !== wanted[field]) Object.assign(patch, { [field]: wanted[field] });
  }
  if (Object.keys(patch).length > 0) writeSettings(prev, patch);
}

function writeSettings(prev: PlayerSettings, patch: Partial<PlayerSettings>): void {
  const next = { ...prev, ...patch };
  // A new zone means the old position (map percent on the old zone) is meaningless.
  if (patch.zoneId !== undefined && patch.zoneId !== prev.zoneId && patch.position === undefined) {
    next.position = null;
  }
  stored.write(next);
  listeners.notify();
}

export function usePlayerSettings(): [PlayerSettings, (patch: Partial<PlayerSettings>) => void] {
  const settings = useSyncExternalStore(listeners.subscribe, stored.read);
  return [settings, updatePlayerSettings];
}

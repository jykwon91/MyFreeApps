import type { WowClassId } from "../../data/classes";
import {
  DEFAULT_DOWNRANK_CLASS,
  DOWNRANK_BONUS_PARAM,
  DOWNRANK_CLASS_PARAM,
  DOWNRANK_LEVEL_PARAM,
  DOWNRANK_LOW_LEVEL_OFF,
  DOWNRANK_LOW_LEVEL_PARAM,
  DOWNRANK_MANA_PARAM,
  DOWNRANK_SPELL_PARAM,
  DOWNRANK_TALENT_PARAM,
  MAX_DOWNRANK_BONUS,
  MAX_TALENT_PCT,
} from "../../data/downrank/downrankConfig";
import { levelCap, playerLevel } from "../../data/levelCap";
import type { DownrankFamily } from "../../types/downrank/downrankFamily";
import type { DownrankKind } from "../../types/downrank/downrankKind";
import type { DownrankSettings } from "../../types/downrank/downrankSettings";
import type { SavedDownrankBonus } from "../../types/downrank/savedDownrankBonus";

/** What the page falls back to with nothing in the URL: the World Map's saved class and level, and the saved bonuses. */
export interface DownrankFallback {
  classId: WowClassId | null;
  level: number | null;
  bonus: SavedDownrankBonus;
}

/** A whole number from `min` to `max`; anything else is null. */
function wholeNumber(raw: string | null, min: number, max: number): number | null {
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** The first family of the class, else of the default class. */
export function defaultFamilyId(families: readonly DownrankFamily[], classId: WowClassId | null): string {
  const own = families.find((f) => f.classId === classId);
  return (own ?? families.find((f) => f.classId === DEFAULT_DOWNRANK_CLASS) ?? families[0]).id;
}

function kindOf(families: readonly DownrankFamily[], familyId: string): DownrankKind | undefined {
  return families.find((f) => f.id === familyId)?.kind;
}

/** The family a URL asks for: its `spell`, else its `class`'s first family, else the saved class's. */
function urlFamily(params: URLSearchParams, families: readonly DownrankFamily[], savedClass: WowClassId | null): DownrankFamily {
  const spell = params.get(DOWNRANK_SPELL_PARAM);
  const named = families.find((f) => f.id === spell);
  if (named) return named;
  const className = params.get(DOWNRANK_CLASS_PARAM);
  const linkedClass = families.find((f) => f.classId === className)?.classId;
  const id = defaultFamilyId(families, linkedClass ?? savedClass);
  return families.find((f) => f.id === id) ?? families[0];
}

/** The settings a URL asks for; anything missing or unreadable falls back. */
export function parseDownrankSettings(
  params: URLSearchParams,
  families: readonly DownrankFamily[],
  fallback: DownrankFallback,
): DownrankSettings {
  const family = urlFamily(params, families, fallback.classId);
  const level = playerLevel(wholeNumber(params.get(DOWNRANK_LEVEL_PARAM), 1, levelCap()));
  return {
    familyId: family.id,
    level: level ?? fallback.level ?? levelCap(),
    bonus: wholeNumber(params.get(DOWNRANK_BONUS_PARAM), 0, MAX_DOWNRANK_BONUS) ?? fallback.bonus[family.kind] ?? 0,
    talentPct: wholeNumber(params.get(DOWNRANK_TALENT_PARAM), 0, MAX_TALENT_PCT) ?? 0,
    manaPct: wholeNumber(params.get(DOWNRANK_MANA_PARAM), 0, MAX_TALENT_PCT) ?? 0,
    lowLevelPenalty: params.get(DOWNRANK_LOW_LEVEL_PARAM) !== DOWNRANK_LOW_LEVEL_OFF,
  };
}

function setOrDelete(params: URLSearchParams, key: string, value: string | null): void {
  if (value) params.set(key, value);
  else params.delete(key);
}

/**
 * `params` with the settings written in. Spell, level and bonus are always written, even a 0 bonus, so a
 * shared link shows the same answer to someone with other saved ones (`class` has done its job by then);
 * zero talents and the default penalty are left out.
 */
export function writeDownrankSettings(params: URLSearchParams, settings: DownrankSettings): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete(DOWNRANK_CLASS_PARAM);
  next.set(DOWNRANK_SPELL_PARAM, settings.familyId);
  next.set(DOWNRANK_LEVEL_PARAM, String(settings.level));
  next.set(DOWNRANK_BONUS_PARAM, String(settings.bonus));
  setOrDelete(next, DOWNRANK_TALENT_PARAM, settings.talentPct ? String(settings.talentPct) : null);
  setOrDelete(next, DOWNRANK_MANA_PARAM, settings.manaPct ? String(settings.manaPct) : null);
  setOrDelete(next, DOWNRANK_LOW_LEVEL_PARAM, settings.lowLevelPenalty ? null : DOWNRANK_LOW_LEVEL_OFF);
  return next;
}

/**
 * `params` after the player changes some settings. A bonus belongs to the kind it was shown for, so a
 * spell of the other kind takes that kind's saved bonus: +healing never carries over as +spell damage.
 */
export function patchDownrankParams(
  params: URLSearchParams,
  families: readonly DownrankFamily[],
  fallback: DownrankFallback,
  patch: Partial<DownrankSettings>,
): URLSearchParams {
  const before = parseDownrankSettings(params, families, fallback);
  const after = { ...before, ...patch };
  const kind = kindOf(families, after.familyId);
  if (patch.bonus === undefined && kind && kind !== kindOf(families, before.familyId)) after.bonus = fallback.bonus[kind] ?? 0;
  return writeDownrankSettings(params, after);
}

/** `params` without the spell, class and level, so the saved player fills them in again. */
export function resetDownrankParams(
  params: URLSearchParams,
  families: readonly DownrankFamily[],
  fallback: DownrankFallback,
): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete(DOWNRANK_SPELL_PARAM);
  next.delete(DOWNRANK_CLASS_PARAM);
  next.delete(DOWNRANK_LEVEL_PARAM);
  const kindFor = (query: URLSearchParams) => kindOf(families, parseDownrankSettings(query, families, fallback).familyId);
  if (kindFor(params) !== kindFor(next)) next.delete(DOWNRANK_BONUS_PARAM);
  return next;
}

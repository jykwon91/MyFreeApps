import {
  MOB_NAME_MAX_LENGTH,
  SKULL_RAID_TARGET,
  TAG_DEFAULT_SPELL,
  TAG_MAX_MOBS,
  TAG_MOB_PLACEHOLDER,
} from "../../data/macros/tagMacro";
import type { TagMacroOptions } from "../../types/macros/tagMacroOptions";
import type { TagMobNames } from "../../types/macros/tagMobNames";

/**
 * Pasted text → mob names: one per line (commas don't split, names can have
 * them), spaces tidied, brackets from a pasted link or quote dropped, repeats
 * removed, at most `TAG_MAX_MOBS`.
 */
export function readMobNames(text: string): TagMobNames {
  const names: string[] = [];
  let hasCut = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^[\s"'[<(]+|[\s"'\]>)]+$/g, "").replace(/\s+/g, " ");
    const name = line.slice(0, MOB_NAME_MAX_LENGTH).trim();
    if (!name || names.some((n) => n.toLowerCase() === name.toLowerCase())) continue;
    if (names.length === TAG_MAX_MOBS) return { names, hasExtra: true, hasCut };
    names.push(name);
    hasCut ||= line.length > MOB_NAME_MAX_LENGTH;
  }
  return { names, hasExtra: false, hasCut };
}

/** The mob names a tag macro takes from pasted text. */
export function parseMobNames(text: string): string[] {
  return readMobNames(text).names;
}

/**
 * Clears the target, targets each mob by its exact name (the last one that's
 * up wins), stops if none is up or it's dead, then casts. Nothing typed yet =
 * the placeholder name and Corruption, so the shape is still clear.
 */
export function buildTagMacro({ mobs, spell, skull }: TagMacroOptions): string {
  const cast = spell.trim() || TAG_DEFAULT_SPELL;
  const names = mobs.length > 0 ? mobs : [TAG_MOB_PLACEHOLDER];
  return [
    `#showtooltip ${cast}`,
    "/cleartarget",
    ...names.map((name) => `/targetexact ${name}`),
    "/stopmacro [noexists][dead]",
    ...(skull ? [`/script SetRaidTarget("target",${SKULL_RAID_TARGET})`] : []),
    `/cast ${cast}`,
  ].join("\n");
}

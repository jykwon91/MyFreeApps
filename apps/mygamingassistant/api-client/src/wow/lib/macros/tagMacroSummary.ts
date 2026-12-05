import { TAG_DEFAULT_SPELL } from "../../data/macros/tagMacro";

/** What the tag macro built from these names and this spell will do, in words. */
export function tagMacroSummary(mobs: readonly string[], spell: string): string {
  const cast = spell.trim() || TAG_DEFAULT_SPELL;
  if (mobs.length === 0) return `Paste a mob's name above. The macro targets it by its exact name and casts ${cast} on it.`;
  if (mobs.length === 1) return `Targets ${mobs[0]} by its exact name and casts ${cast} on it. Does nothing if it isn't close enough to target or is dead.`;
  return `Targets whichever of these is up (the last one in the list if several are) and casts ${cast} on it. Does nothing if none is close enough to target.`;
}

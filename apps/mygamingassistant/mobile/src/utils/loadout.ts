import { LOADOUT_KEY_PREFIX } from "../constants/boardPrefs";

/** Where a game's loadout for one side is kept. */
export function loadoutKey(gameSlug: string, side: string): string {
  return `${LOADOUT_KEY_PREFIX}.${gameSlug}.${side}`;
}

/** The utility slugs saved as a loadout; anything that isn't a list of text is no loadout. */
export function parseLoadout(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((value): value is string => typeof value === "string"))];
  } catch {
    return [];
  }
}

/** The loadout with `slug` taken out if it's in, put in if it isn't. */
export function toggledLoadout(loadout: readonly string[], slug: string): string[] {
  return loadout.includes(slug) ? loadout.filter((each) => each !== slug) : [...loadout, slug];
}

/**
 * The utilities a board asks for: what the loadout and the utility chips agree on. With only one of them set it is that one;
 * with neither, none (no filter, so every utility). With both and nothing in common it is `[]` too, which asks for everything,
 * so `isLoadoutExcludingAll` says that case apart.
 */
export function effectiveUtilities(loadout: readonly string[], selected: readonly string[]): string[] {
  if (loadout.length === 0) return [...selected];
  if (selected.length === 0) return [...loadout];
  return selected.filter((slug) => loadout.includes(slug));
}

/** Whether the loadout and the utility chips leave no utility at all: the board shows nothing, not everything. */
export function isLoadoutExcludingAll(loadout: readonly string[], selected: readonly string[]): boolean {
  return loadout.length > 0 && selected.length > 0 && effectiveUtilities(loadout, selected).length === 0;
}

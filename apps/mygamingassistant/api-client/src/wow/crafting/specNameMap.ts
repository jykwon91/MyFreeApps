import type { CraftingFile } from "../types/crafting";

/** What a spec-only option is called when the file has no name for its specialization. */
export const SPEC_NAME_FALLBACK = "Specialization";

/** Specialization spell -> its name, for the chip on a recipe only that specialization can learn. */
export function specNameMap(file: Pick<CraftingFile, "specs">): ReadonlyMap<number, string> {
  return new Map((file.specs ?? []).map((spec) => [spec.spell, spec.name]));
}

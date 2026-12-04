import type { OtherItem } from "../../types/itemPages/otherItem";

/** "Requires Argent Dawn - Friendly", as the game words a reputation requirement. */
export function reputationText(item: Pick<OtherItem, "faction" | "rank">): string {
  return `Requires ${item.faction} - ${item.rank}`;
}

/** "Requires First Aid (125)". */
export function skillText([profession, rank]: readonly [string, number]): string {
  return `Requires ${profession} (${rank})`;
}

/** Said when the files name an effect but don't describe it in full. */
export function hiddenEffectsText(count: number): string {
  return count === 1
    ? "+ 1 effect the game files don't describe in full."
    : `+ ${count} effects the game files don't describe in full.`;
}

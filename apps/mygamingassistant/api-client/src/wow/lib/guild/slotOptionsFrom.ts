import type { GuildMatch } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";

/**
 * One slot's options from its matches, already ranked best first. The same recipe from a second crafter is
 * dropped: its reagent cost is the same, so a cost limit can never prefer it. The first option is untouched.
 */
export function slotOptionsFrom(ranked: readonly GuildMatch[]): GuildSlotOptions {
  const seen = new Set<number>();
  const kept = ranked.filter((m) => {
    if (seen.has(m.proposed.spell)) return false;
    seen.add(m.proposed.spell);
    return true;
  });
  const [first, ...rest] = kept;
  return { options: [first, ...rest] };
}

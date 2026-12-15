import { compareSimMatches } from "./sim/compareSimMatches";
import type { GuildMatch } from "../../types/guild/guildMatch";

/**
 * Orders cards by their best option: simulated matches first (in their own order), then quick ones biggest
 * gain first, so what's worth most leads the list and a small enchant sits below a big one; ties by member,
 * then slot, never roster order. Gear and enchants alike.
 */
export function compareHelpMatches(a: GuildMatch, b: GuildMatch): number {
  return (
    compareSimMatches(a, b) ||
    (b.upgrade?.points ?? 0) - (a.upgrade?.points ?? 0) ||
    a.beneficiary.slug.localeCompare(b.beneficiary.slug) ||
    a.slot.blizzard_slot.localeCompare(b.slot.blizzard_slot)
  );
}

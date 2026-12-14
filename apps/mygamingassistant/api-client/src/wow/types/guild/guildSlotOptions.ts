import type { GuildMatch } from "./guildMatch";

/**
 * Every option for one (beneficiary, slot), best first. The first is the one shown when no cost limit is set;
 * the rest are what a limit falls back to. All options share a type, a beneficiary and a slot.
 */
export interface GuildSlotOptions {
  options: readonly [GuildMatch, ...GuildMatch[]];
}

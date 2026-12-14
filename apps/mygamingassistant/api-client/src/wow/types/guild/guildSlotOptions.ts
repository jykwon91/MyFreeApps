import type { GuildMatch } from "./guildMatch";

/**
 * Every option for one (beneficiary, slot), best first. The first two are shown when no cost limit is set;
 * the rest are what a limit falls back to. Each is a different recipe. All options share a type, a beneficiary and a slot.
 */
export interface GuildSlotOptions {
  options: readonly [GuildMatch, ...GuildMatch[]];
}

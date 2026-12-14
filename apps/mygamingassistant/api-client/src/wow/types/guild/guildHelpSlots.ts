import type { GuildSlotOptions } from "./guildSlotOptions";

/** Every slot's options, per kind of match. */
export interface GuildHelpSlots {
  enchant: GuildSlotOptions[];
  gear: GuildSlotOptions[];
}

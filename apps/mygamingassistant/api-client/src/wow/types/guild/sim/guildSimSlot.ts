import type { GuildSimOption } from "./guildSimOption";
import type { SimSlot } from "./simSlot";

export interface GuildSimSlot {
  slot: SimSlot;
  /** How many candidates were simulated for the slot. */
  tried: number;
  /** Upgrades then trade-offs, each best first. */
  options: GuildSimOption[];
  /** Names of the others whose new item has an effect the sim leaves out. */
  uncounted: string[];
}

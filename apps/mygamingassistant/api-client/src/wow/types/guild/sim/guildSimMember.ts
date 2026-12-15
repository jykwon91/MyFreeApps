import type { GuildSimResistance } from "./guildSimResistance";
import type { GuildSimSlot } from "./guildSimSlot";
import type { SimAbilityGap } from "./simAbilityGap";
import type { SimAssumedEffect } from "./simAssumedEffect";
import type { SimEffect } from "./simEffect";
import type { SimUncomparedCraft } from "./simUncomparedCraft";

export interface GuildSimMember {
  slug: string;
  computed_at: string;
  /** What every number for the member leaves out or takes for granted, and the crafts never tried. */
  not_counted: {
    worn: SimEffect[];
    abilities: SimAbilityGap[];
    assumed: SimAssumedEffect[];
    crafts: SimUncomparedCraft[];
    /** What the member's profile takes for granted that their sheet doesn't say (no talents spent). */
    assumptions: string[];
  };
  slots: GuildSimSlot[];
  /** Each school's resistance fight the member has results for, judged apart from `slots`. */
  resistance: GuildSimResistance[];
}

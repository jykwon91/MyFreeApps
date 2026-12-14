import type { GuildSimSlot } from "./guildSimSlot";
import type { SimAbilityGap } from "./simAbilityGap";
import type { SimEffect } from "./simEffect";

export interface GuildSimMember {
  slug: string;
  computed_at: string;
  /** What every number for the member leaves out. */
  not_counted: { worn: SimEffect[]; abilities: SimAbilityGap[] };
  slots: GuildSimSlot[];
}

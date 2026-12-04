import type { WowSymbolName } from "../wowSymbolName";
import type { GuildTitleTier } from "./guildTitleTier";

/** A guild title a board's leader earns (this site's, not an in-game title). */
export interface GuildTitleDef {
  title: string;
  icon: WowSymbolName;
  /** What it's for, lower case: "most honorable kills". */
  earnedFor: string;
  tier: GuildTitleTier;
  /** One line in the game's voice. */
  flavor: string;
}

import type { GuildTitleDef } from "./guildTitleDef";

/** A thing every member will eventually reach, whose title goes to whoever gets there first. */
export interface GuildMilestoneDef extends Omit<GuildTitleDef, "tier"> {
  /** The backend's milestone key. */
  key: string;
  /** What's still up for grabs, short: "Every dungeon cleared". */
  goal: string;
}

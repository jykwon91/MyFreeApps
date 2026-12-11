import type { GuildMemberName } from "./guildMemberName";
import type { WowSymbolName } from "../wowSymbolName";

/** One first on the Home tab's showcase: a milestone someone reached first, or a finished race. */
export interface GuildFirst {
  id: string;
  /** The title it gave, or the race's name. */
  title: string;
  icon: WowSymbolName;
  /** What the holder did, lower case: "first to clear every dungeon". */
  earnedFor: string;
  flavor: string | null;
  holder: GuildMemberName;
  /** The stored UTC day we first saw it ("2026-11-12"); null when nothing recorded it (never guessed). */
  day: string | null;
  /** Reached within the last `GUILD_FIRST_NEW_DAYS` days. */
  isNew: boolean;
}

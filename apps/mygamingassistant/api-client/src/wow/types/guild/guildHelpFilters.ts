import type { GuildHelpMode } from "./guildHelpMode";
import type { GuildMatchType } from "./guildMatch";

/** The Help each other tab's choices, kept in the URL. */
export interface GuildHelpFilters {
  type: GuildMatchType | "all";
  /** Score gear for PvE or PvP. */
  mode: GuildHelpMode;
  /** Who the help is for (a member slug); null = everyone. */
  forSlug: string | null;
  /** Whose recipes count (a member slug); null = anyone in the guild. */
  bySlug: string | null;
  /** Only matches for members at the level cap (everyone else hidden). */
  maxLevelOnly: boolean;
}

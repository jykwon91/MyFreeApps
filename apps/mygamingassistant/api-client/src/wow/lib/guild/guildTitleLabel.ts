import { GUILD_TITLE_COPY } from "../../data/guild/guildTitles";
import type { GuildTitle } from "../../types/guild/guildTitle";

/** What a screen reader says for a title's badge, the same words the website reads: "Guild title: This week Bloodletter (most honorable kills)". */
export function guildTitleLabel(title: GuildTitle): string {
  const tags: string[] = [];
  if (title.weekly) tags.push(GUILD_TITLE_COPY.weekly);
  if (title.milestone) tags.push(GUILD_TITLE_COPY.first);
  return [GUILD_TITLE_COPY.badgePrefix, ...tags, title.title, `(${title.earnedFor})`].join(" ");
}

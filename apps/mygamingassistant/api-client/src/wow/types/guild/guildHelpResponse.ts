import type { GuildHelpMember } from "./guildHelpMember";

/** `GET /api/wow/guilds/{slug}/help` — raw sheet data for every live guild member. */
export interface GuildHelpResponse {
  members: GuildHelpMember[];
}

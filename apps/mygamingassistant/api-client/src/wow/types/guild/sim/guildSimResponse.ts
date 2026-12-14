import type { GuildSimMember } from "./guildSimMember";

/** `GET /api/wow/guilds/{slug}/sim` — only members whose results are of the gear they wear now. */
export interface GuildSimResponse {
  members: GuildSimMember[];
}

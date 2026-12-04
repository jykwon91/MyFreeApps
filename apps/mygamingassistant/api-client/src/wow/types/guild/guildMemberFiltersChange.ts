import type { GuildMemberFilters } from "./guildMemberFilters";

/** A change to the member list's state, worked out from the state it is applied to. */
export type GuildMemberFiltersChange = (current: GuildMemberFilters) => GuildMemberFilters;

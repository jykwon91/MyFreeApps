import { GUILD_HELP_TEXT, HELP_MODE_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildHelpFilters } from "@mygamingassistant/api-client/wow/types/guild/guildHelpFilters";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";

/** How many of the folded filters (score, level, made by, help for) are off their default. */
export function helpFilterCount({ mode, maxLevelOnly, bySlug, forSlug }: GuildHelpFilters): number {
  return [mode !== "pve", maxLevelOnly, bySlug !== null, forSlug !== null].filter(Boolean).length;
}

function nameOf(slug: string | null, members: readonly GuildHelpMember[]): string | null {
  const member = slug === null ? null : members.find((each) => each.slug === slug);
  return member ? memberFullName(member) : null;
}

/** What the folded filters say, "PvP · Level 60 only · Made by Test Character 1"; null when none is set. */
export function helpFilterSummary(filters: GuildHelpFilters, members: readonly GuildHelpMember[]): string | null {
  const madeBy = nameOf(filters.bySlug, members);
  const helpFor = nameOf(filters.forSlug, members);
  const parts = [
    filters.mode === "pve" ? null : HELP_MODE_LABELS[filters.mode],
    filters.maxLevelOnly ? GUILD_HELP_TEXT.maxLevelOnly : null,
    madeBy === null ? null : GUILD_HELP_PHONE_COPY.madeBySummary(madeBy),
    helpFor === null ? null : GUILD_HELP_PHONE_COPY.forSummary(helpFor),
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : GUILD_HELP_PHONE_COPY.filtersSummary(parts);
}

/** A number that changes whenever any filter (or the resistance school the view is on, `view`) does, for reading the result count out again when a filter changes and the count doesn't. */
export function helpFiltersKey({ type, mode, forSlug, bySlug, maxLevelOnly }: GuildHelpFilters, view = ""): number {
  return [...[type, mode, forSlug, bySlug, maxLevelOnly, view].join("|")].reduce((key, char) => (key * 31 + char.charCodeAt(0)) % 1_000_003, 7);
}

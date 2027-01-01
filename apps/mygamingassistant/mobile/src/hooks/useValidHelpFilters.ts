import type { GuildHelpFilters } from "@mygamingassistant/api-client/wow/types/guild/guildHelpFilters";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import { useEffect } from "react";

/**
 * A link can name any member in `?help_for=` or `?help_by=`. Once the guild's members are known, one who isn't in the guild (or, for "Made by", has
 * no profession) is dropped from the route, so the pickers never show a choice they don't list and no card is hidden by it.
 */
export function useValidHelpFilters(filters: GuildHelpFilters, members: readonly GuildHelpMember[], update: (patch: Partial<GuildHelpFilters>) => void): void {
  const { forSlug, bySlug } = filters;
  useEffect(() => {
    if (members.length === 0) return;
    const patch: Partial<GuildHelpFilters> = {};
    if (forSlug !== null && !members.some((member) => member.slug === forSlug)) patch.forSlug = null;
    if (bySlug !== null && !members.some((member) => member.slug === bySlug && member.professions.length > 0)) patch.bySlug = null;
    if (Object.keys(patch).length > 0) update(patch);
  }, [forSlug, bySlug, members, update]);
}

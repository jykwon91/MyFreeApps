/**
 * "Help each other" tab: finds enchant and gear-upgrade opportunities between
 * guild members. Quick picks are computed client-side from stored sheets; in PvE,
 * a level-60 member with complete stored simulation results is ranked by those.
 */
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import GuildHelpFilterBar from "@/games/wow-forever/components/guild/GuildHelpFilterBar";
import GuildSimError from "@/games/wow-forever/components/guild/GuildSimError";
import GuildEmptySlots from "@/games/wow-forever/components/guild/GuildEmptySlots";
import GuildSimNotes from "@/games/wow-forever/components/guild/GuildSimNotes";
import GuildHelpSkeleton from "@/games/wow-forever/components/guild/GuildHelpSkeleton";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import GuildResistSection from "@/games/wow-forever/components/guild/GuildResistSection";
import GuildResistSkeleton from "@/games/wow-forever/components/guild/GuildResistSkeleton";
import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { useGetGuildHelpQuery, useGetGuildSimQuery } from "@mygamingassistant/api-client/wow/api/wowGuildApi";
import { useGuildHelp } from "@mygamingassistant/api-client/wow/hooks/useGuildHelp";
import { useGuildHelpFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildHelpFilters";
import { helpPickKey } from "@mygamingassistant/api-client/wow/lib/guild/helpRanking";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";

interface GuildHelpTabProps {
  slug: string;
}

/** The guild "Help each other" tab. */
export default function GuildHelpTab({ slug }: GuildHelpTabProps) {
  const [filters, update] = useGuildHelpFilters();
  const { mode, forSlug } = filters;
  const help = useGuildHelp(slug, filters);
  const { members, crafter, sim, slots, totalSlots, picks, emptySlots, helped, failures, prices } = help;
  // Only for the retry buttons: the hook reads the same cached queries.
  const helpQuery = useGetGuildHelpQuery(slug);
  const simQuery = useGetGuildSimQuery(slug);

  if (failures.help) {
    return <LoadErrorRetry message={GUILD_HELP_PROBLEM} onRetry={helpQuery.refetch} retrying={helpQuery.isFetching} />;
  }

  if (failures.crafting) {
    return <LoadErrorRetry message={GUILD_HELP_PROBLEM} onRetry={help.retry} retrying={false} />;
  }

  if (help.isLoadingBase || help.isSimLoading) {
    return (
      <div className="space-y-4">
        <GuildHelpSkeleton />
        {mode === "pve" && <GuildResistSkeleton />}
      </div>
    );
  }

  const crafterName = crafter ? memberFullName(crafter) : null;
  let emptyText: string = GUILD_HELP_TEXT.noneForFilter;
  if (totalSlots === 0) emptyText = crafterName ? GUILD_HELP_TEXT.madeByNone(crafterName) : GUILD_HELP_TEXT.noneAtAll;

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-xl border bg-card/50 p-3 sm:p-4" aria-label="Help each other">
        <h2 className="text-lg font-semibold">Help each other</h2>
        <GuildHelpFilterBar members={members} filters={filters} onChange={update} />
        <p className="text-sm text-muted-foreground" data-testid="help-weights-note">
          {GUILD_HELP_TEXT.weightsNote[mode]}
          {sim.simulated.size > 0 && ` ${GUILD_SIM_TEXT.explainer}`}
        </p>
        {failures.sim && <GuildSimError onRetry={simQuery.refetch} retrying={simQuery.isFetching} />}
        <GuildSimNotes
          notes={forSlug === null ? slots.notes : slots.notes.filter((note) => note.slug === forSlug)}
          members={members}
        />
        {crafterName && picks.length > 0 && (
          <p className="text-sm font-medium" data-testid="help-made-by-summary">
            {GUILD_HELP_TEXT.madeBySummary(crafterName, helped)}
          </p>
        )}
        {picks.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground" data-testid="help-empty">
            {emptyText}
          </p>
        ) : (
          <ul className="space-y-2" aria-label={`${picks.length} help opportunities`} data-testid="help-match-list">
            {picks.map((pick) => (
              <GuildMatchCard
                // One card per member, slot and type.
                key={helpPickKey(pick)}
                pick={pick}
                prices={prices ?? undefined}
              />
            ))}
          </ul>
        )}
        <GuildEmptySlots slots={emptySlots} />
      </section>
      {mode === "pve" && simQuery.isSuccess && help.craftingFiles !== null && (
        <GuildResistSection
          members={members}
          simulated={sim.simulated}
          craftingFiles={help.craftingFiles}
          itemsById={help.itemsById}
          crafters={help.crafters}
          keep={help.keep}
          prices={prices ?? undefined}
        />
      )}
    </div>
  );
}

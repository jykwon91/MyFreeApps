/**
 * "Help each other" tab: finds enchant and gear-upgrade opportunities between
 * guild members. Quick picks are computed client-side from stored sheets; in PvE,
 * a level-60 member with complete stored simulation results is ranked by those.
 */
import { useCallback, useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import GuildHelpFilterBar from "@/games/wow-forever/components/guild/GuildHelpFilterBar";
import GuildSimError from "@/games/wow-forever/components/guild/GuildSimError";
import GuildEmptySlots from "@/games/wow-forever/components/guild/GuildEmptySlots";
import GuildSimNotes from "@/games/wow-forever/components/guild/GuildSimNotes";
import GuildHelpSkeleton from "@/games/wow-forever/components/guild/GuildHelpSkeleton";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import GuildResistSection from "@/games/wow-forever/components/guild/GuildResistSection";
import GuildResistSkeleton from "@/games/wow-forever/components/guild/GuildResistSkeleton";
import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT, NO_HELP_ITEMS } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { ENCHANT_APPLIERS } from "@mygamingassistant/api-client/wow/data/guild/enchantAppliersData";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { useGetGuildHelpQuery, useGetGuildSimQuery } from "@mygamingassistant/api-client/wow/api/wowGuildApi";
import { useClientItems } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { useGuildHelpFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildHelpFilters";
import { useHelpCraftingFiles } from "@mygamingassistant/api-client/wow/hooks/useHelpCraftingFiles";
import { emptyEnchantSlots } from "@mygamingassistant/api-client/wow/lib/guild/emptyEnchantSlots";
import { mergeApplierSlots } from "@mygamingassistant/api-client/wow/lib/guild/mergeApplierSlots";
import { rankEnchantOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildEnchantMatches";
import { compareHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/compareHelpMatches";
import { rankGearOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildGearMatches";
import { selectHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/selectHelpMatches";
import { simSlotOptions } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSlotOptions";
import { splitSimMembers } from "@mygamingassistant/api-client/wow/lib/guild/sim/splitSimMembers";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildHelpSlots } from "@mygamingassistant/api-client/wow/types/guild/guildHelpSlots";
import type { GuildHelpPick } from "@mygamingassistant/api-client/wow/types/guild/guildHelpPick";
import type { GuildSlotOptions } from "@mygamingassistant/api-client/wow/types/guild/guildSlotOptions";
import type { SimMemberNote } from "@mygamingassistant/api-client/wow/types/guild/sim/simMemberNote";

interface GuildHelpTabProps {
  slug: string;
}

/** The guild "Help each other" tab. */
export default function GuildHelpTab({ slug }: GuildHelpTabProps) {
  const [filters, update] = useGuildHelpFilters();
  const { type, mode, forSlug, bySlug, maxLevelOnly } = filters;

  const helpQuery = useGetGuildHelpQuery(slug);
  const isReady = helpQuery.isSuccess && !!helpQuery.data;
  const simQuery = useGetGuildSimQuery(slug);
  // Simulations are of PvE fights: PvP stays on quick picks.
  const simData = mode === "pve" ? simQuery.data : undefined;

  const craftingState = useHelpCraftingFiles(isReady);
  const itemsState = useClientItems(isReady);
  // For the stats an Equip spell gives, which the item list doesn't carry.
  const gearData = useGearData(isReady);
  const { prices } = useAuctionPrices();

  const members = useMemo(
    () => helpQuery.data?.members ?? [],
    [helpQuery.data],
  );

  // "Made by" someone: only their recipes count, so their best offer per slot shows even where a guild mate's is better.
  const crafter = bySlug === null ? null : (members.find((m) => m.slug === bySlug) ?? null);
  const crafters = useMemo(() => (crafter ? [crafter] : members), [crafter, members]);

  const sim = useMemo(() => splitSimMembers(members, simData), [members, simData]);

  // Every option per slot, best first.
  const slots = useMemo<GuildHelpSlots & { notes: SimMemberNote[] }>(() => {
    if (!isReady || craftingState.files === null) return { enchant: [], gear: [], notes: [] };

    if (itemsState.status === "loading" || gearData.status === "loading") return { enchant: [], gear: [], notes: [] };
    const itemList = itemsState.status === "ready" ? itemsState.list : null;

    const enchantingFile = craftingState.files.get(PROFESSION_SKILL_LINES.enchanting);
    // Without the item list, weapon speeds are unknown, so flat weapon damage isn't weighed.
    const itemsById = itemList?.byId ?? NO_HELP_ITEMS;
    const quick = members.filter((m) => !sim.simulated.has(m.slug));
    const appliers = {
      appliers: ENCHANT_APPLIERS,
      kitRecipes: craftingState.files.get(PROFESSION_SKILL_LINES.leatherworking)?.recipes ?? [],
      includeUncrafted: crafter === null,
    };
    const enchant = enchantingFile
      ? rankEnchantOptions(quick, enchantingFile, itemsById, crafters, mode, appliers)
      : [];
    const gear =
      itemList && gearData.status === "ready"
        ? rankGearOptions(quick, craftingState.files, itemList, gearData.gear, crafters, mode)
        : [];
    const simulated = simSlotOptions(members, sim.simulated, craftingState.files, itemsById, crafters);

    // The simulation runs crafts only, so simulated members' kits and quest / vendor enchants come from the quick ranking.
    const simulatedAppliers = enchantingFile
      ? rankEnchantOptions(
          members.filter((m) => sim.simulated.has(m.slug)),
          { ...enchantingFile, recipes: [] },
          itemsById,
          crafters,
          mode,
          appliers,
        )
      : [];

    return {
      enchant: [...enchant, ...mergeApplierSlots(simulated.enchant, simulatedAppliers)],
      gear: [...gear, ...simulated.gear],
      notes: [...sim.notes, ...simulated.notes],
    };
  }, [isReady, craftingState.files, members, itemsState, gearData, crafter, crafters, mode, sim]);
  const totalSlots = slots.enchant.length + slots.gear.length;

  const keep = useCallback((slot: GuildSlotOptions): boolean => {
    const m = slot.options[0];
    if (type !== "all" && m.type !== type) return false;
    if (forSlug !== null && m.beneficiary.slug !== forSlug) return false;
    if (maxLevelOnly && m.beneficiary.level < MAX_LEVEL) return false;
    return true;
  }, [type, forSlug, maxLevelOnly]);

  const filtered = useMemo<GuildHelpPick[]>(() => {
    // Biggest worth first, so a small enchant's card sits below the big ones.
    const enchants = selectHelpMatches(slots.enchant.filter(keep), compareHelpMatches);
    const gear = selectHelpMatches(slots.gear.filter(keep), compareHelpMatches);
    return [...enchants, ...gear];
  }, [slots, keep]);

  // Said of the whole guild, so not while the list is one member's crafts.
  const emptySlots = useMemo(() => {
    const enchanting = craftingState.files?.get(PROFESSION_SKILL_LINES.enchanting);
    if (!enchanting || itemsState.status === "loading" || crafter || type === "gear") return [];
    const carded = new Set(
      slots.enchant.map(({ options: [best] }) => `${best.beneficiary.slug}|${best.slot.blizzard_slot}`),
    );
    const itemsById = itemsState.status === "ready" ? itemsState.list.byId : NO_HELP_ITEMS;
    return emptyEnchantSlots(members, carded, enchanting.recipes, ENCHANT_APPLIERS, itemsById, mode).filter(
      ({ beneficiary }) =>
        (forSlug === null || beneficiary.slug === forSlug) && (!maxLevelOnly || beneficiary.level >= MAX_LEVEL),
    );
  }, [craftingState.files, itemsState, crafter, type, slots, members, mode, forSlug, maxLevelOnly]);

  if (helpQuery.isError) {
    return <LoadErrorRetry message={GUILD_HELP_PROBLEM} onRetry={helpQuery.refetch} retrying={helpQuery.isFetching} />;
  }

  if (craftingState.error) {
    return <LoadErrorRetry message={GUILD_HELP_PROBLEM} onRetry={craftingState.retry} retrying={false} />;
  }

  const isLoading =
    helpQuery.isLoading ||
    (mode === "pve" && simQuery.isLoading) ||
    craftingState.files === null ||
    (isReady && (itemsState.status === "loading" || gearData.status === "loading"));

  if (isLoading) {
    return (
      <div className="space-y-4">
        <GuildHelpSkeleton />
        {mode === "pve" && <GuildResistSkeleton />}
      </div>
    );
  }

  const crafterName = crafter ? memberFullName(crafter) : null;
  const helped = new Set(filtered.map((p) => p.best.beneficiary.slug)).size;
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
        {mode === "pve" && simQuery.isError && <GuildSimError onRetry={simQuery.refetch} retrying={simQuery.isFetching} />}
        <GuildSimNotes
          notes={forSlug === null ? slots.notes : slots.notes.filter((note) => note.slug === forSlug)}
          members={members}
        />
        {crafterName && filtered.length > 0 && (
          <p className="text-sm font-medium" data-testid="help-made-by-summary">
            {GUILD_HELP_TEXT.madeBySummary(crafterName, helped)}
          </p>
        )}
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground" data-testid="help-empty">
            {emptyText}
          </p>
        ) : (
          <ul className="space-y-2" aria-label={`${filtered.length} help opportunities`} data-testid="help-match-list">
            {filtered.map((pick) => (
              <GuildMatchCard
                // One card per member, slot and type.
                key={`${pick.best.type}-${pick.best.beneficiary.slug}-${pick.best.slot.blizzard_slot}`}
                pick={pick}
                prices={prices ?? undefined}
              />
            ))}
          </ul>
        )}
        <GuildEmptySlots slots={emptySlots} />
      </section>
      {mode === "pve" && simQuery.isSuccess && craftingState.files !== null && (
        <GuildResistSection
          members={members}
          simulated={sim.simulated}
          craftingFiles={craftingState.files}
          itemsById={itemsState.status === "ready" ? itemsState.list.byId : NO_HELP_ITEMS}
          crafters={crafters}
          keep={keep}
          prices={prices ?? undefined}
        />
      )}
    </div>
  );
}

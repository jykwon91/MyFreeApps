/**
 * "Help each other" tab: finds enchant and gear-upgrade opportunities between
 * guild members. Quick picks are computed client-side from stored sheets; in PvE,
 * a level-60 member with complete stored simulation results is ranked by those,
 * and their resistance fights follow in a section of their own.
 */
import { useCallback, useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import GuildHelpFilterBar from "@/games/wow-forever/components/guild/GuildHelpFilterBar";
import GuildSimError from "@/games/wow-forever/components/guild/GuildSimError";
import GuildSimNotes from "@/games/wow-forever/components/guild/GuildSimNotes";
import GuildHelpSkeleton from "@/games/wow-forever/components/guild/GuildHelpSkeleton";
import GuildMatchCardsSkeleton from "@/games/wow-forever/components/guild/GuildMatchCardsSkeleton";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import GuildResistSection from "@/games/wow-forever/components/guild/GuildResistSection";
import GuildResistSkeleton from "@/games/wow-forever/components/guild/GuildResistSkeleton";
import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT, NO_HELP_ITEMS } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { COPPER_PER_GOLD } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { useGetGuildHelpQuery, useGetGuildSimQuery } from "@mygamingassistant/api-client/wow/api/wowGuildApi";
import { useClientItems } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { useGuildHelpFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildHelpFilters";
import { useHelpCraftingFiles } from "@mygamingassistant/api-client/wow/hooks/useHelpCraftingFiles";
import { rankEnchantOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildEnchantMatches";
import { compareGearMatches, rankGearOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildGearMatches";
import { matchReagentCost } from "@mygamingassistant/api-client/wow/lib/guild/matchReagentCost";
import { selectHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/selectHelpMatches";
import { simSlotOptions } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSlotOptions";
import { splitSimMembers } from "@mygamingassistant/api-client/wow/lib/guild/sim/splitSimMembers";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildHelpSlots } from "@mygamingassistant/api-client/wow/types/guild/guildHelpSlots";
import type { GuildHelpSelection } from "@mygamingassistant/api-client/wow/types/guild/guildHelpSelection";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";
import type { GuildSlotOptions } from "@mygamingassistant/api-client/wow/types/guild/guildSlotOptions";
import type { SimMemberNote } from "@mygamingassistant/api-client/wow/types/guild/sim/simMemberNote";
import type { HelpPriceState } from "@mygamingassistant/api-client/wow/types/guild/helpPriceState";

interface GuildHelpTabProps {
  slug: string;
}

/** The guild "Help each other" tab. */
export default function GuildHelpTab({ slug }: GuildHelpTabProps) {
  const [filters, update] = useGuildHelpFilters();
  const { type, mode, forSlug, bySlug, maxLevelOnly, maxCostGold } = filters;

  const helpQuery = useGetGuildHelpQuery(slug);
  const isReady = helpQuery.isSuccess && !!helpQuery.data;
  const simQuery = useGetGuildSimQuery(slug);
  // Simulations are of PvE fights: PvP stays on quick picks.
  const simData = mode === "pve" ? simQuery.data : undefined;

  const craftingState = useHelpCraftingFiles(isReady);
  const itemsState = useClientItems(isReady);
  // For the stats an Equip spell gives, which the item list doesn't carry.
  const gearData = useGearData(isReady);
  const pricesState = useAuctionPrices();
  const { prices } = pricesState;

  const members = useMemo(
    () => helpQuery.data?.members ?? [],
    [helpQuery.data],
  );

  // "Made by" someone: only their recipes count, so their best offer per slot shows even where a guild mate's is better.
  const crafter = bySlug === null ? null : (members.find((m) => m.slug === bySlug) ?? null);
  const crafters = useMemo(() => (crafter ? [crafter] : members), [crafter, members]);

  const sim = useMemo(() => splitSimMembers(members, simData), [members, simData]);

  // Every option per slot, best first. A cost limit picks from these; nothing is scored again.
  const slots = useMemo<GuildHelpSlots & { notes: SimMemberNote[] }>(() => {
    if (!isReady || craftingState.files === null) return { enchant: [], gear: [], notes: [] };

    if (itemsState.status === "loading" || gearData.status === "loading") return { enchant: [], gear: [], notes: [] };
    const itemList = itemsState.status === "ready" ? itemsState.list : null;

    const enchantingFile = craftingState.files.get(PROFESSION_SKILL_LINES.enchanting);
    // Without the item list, weapon speeds are unknown, so flat weapon damage isn't weighed.
    const itemsById = itemList?.byId ?? NO_HELP_ITEMS;
    const quick = members.filter((m) => !sim.simulated.has(m.slug));
    const enchant = enchantingFile ? rankEnchantOptions(quick, enchantingFile, itemsById, crafters, mode) : [];
    const gear =
      itemList && gearData.status === "ready"
        ? rankGearOptions(quick, craftingState.files, itemList, gearData.gear, crafters, mode)
        : [];
    const simulated = simSlotOptions(members, sim.simulated, craftingState.files, itemsById, crafters);

    return {
      enchant: [...enchant, ...simulated.enchant],
      gear: [...gear, ...simulated.gear],
      notes: [...sim.notes, ...simulated.notes],
    };
  }, [isReady, craftingState.files, members, itemsState, gearData, crafters, mode, sim]);
  const totalSlots = slots.enchant.length + slots.gear.length;

  // A limit needs prices: until they load it waits (cards show as loading), and if they fail it says so.
  let priceState: HelpPriceState = "ready";
  if (pricesState.status === LOAD_STATUS.loading) priceState = "loading";
  else if (pricesState.status === LOAD_STATUS.error) priceState = "unavailable";
  const capCopper = maxCostGold === null || priceState !== "ready" ? null : maxCostGold * COPPER_PER_GOLD;

  const keep = useCallback((slot: GuildSlotOptions): boolean => {
    const m = slot.options[0];
    if (type !== "all" && m.type !== type) return false;
    if (forSlug !== null && m.beneficiary.slug !== forSlug) return false;
    if (maxLevelOnly && m.beneficiary.level < MAX_LEVEL) return false;
    return true;
  }, [type, forSlug, maxLevelOnly]);
  const costOf = useCallback((m: GuildMatch) => matchReagentCost(m, prices), [prices]);

  const selection = useMemo<GuildHelpSelection>(() => {
    const enchants = selectHelpMatches(slots.enchant.filter(keep), costOf, capCopper);
    const gear = selectHelpMatches(slots.gear.filter(keep), costOf, capCopper, compareGearMatches);
    return {
      picks: [...enchants.picks, ...gear.picks],
      slotCount: enchants.slotCount + gear.slotCount,
      hiddenUnknownPrice: enchants.hiddenUnknownPrice + gear.hiddenUnknownPrice,
    };
  }, [slots, keep, costOf, capCopper]);
  const filtered = selection.picks;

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

  const capLoading = maxCostGold !== null && priceState === "loading";
  const crafterName = crafter ? memberFullName(crafter) : null;
  const helped = new Set(filtered.map((p) => p.best.beneficiary.slug)).size;
  let emptyText: string = GUILD_HELP_TEXT.noneForFilter;
  if (capCopper !== null && selection.slotCount > 0) emptyText = GUILD_HELP_TEXT.maxCostNone;
  if (totalSlots === 0) emptyText = crafterName ? GUILD_HELP_TEXT.madeByNone(crafterName) : GUILD_HELP_TEXT.noneAtAll;

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-xl border bg-card/50 p-3 sm:p-4" aria-label="Help each other">
        <h2 className="text-lg font-semibold">Help each other</h2>
        <GuildHelpFilterBar
          members={members}
          filters={filters}
          onChange={update}
          priceState={priceState}
          hiddenUnknownPrice={selection.hiddenUnknownPrice}
          onRetryPrices={pricesState.retry}
        />
        <p className="text-sm text-muted-foreground" data-testid="help-weights-note">
          {GUILD_HELP_TEXT.weightsNote[mode]}
          {sim.simulated.size > 0 && ` ${GUILD_SIM_TEXT.explainer}`}
        </p>
        {mode === "pve" && simQuery.isError && <GuildSimError onRetry={simQuery.refetch} retrying={simQuery.isFetching} />}
        <GuildSimNotes
          notes={forSlug === null ? slots.notes : slots.notes.filter((note) => note.slug === forSlug)}
          members={members}
        />
        {crafterName && filtered.length > 0 && !capLoading && (
          <p className="text-sm font-medium" data-testid="help-made-by-summary">
            {GUILD_HELP_TEXT.madeBySummary(crafterName, helped)}
          </p>
        )}
        {maxCostGold !== null && priceState === "unavailable" && (
          <p className="text-sm font-medium text-amber-700 dark:text-amber-400" data-testid="help-max-cost-unavailable">
            {GUILD_HELP_TEXT.maxCostPricesUnavailable}
          </p>
        )}
        {capLoading ? (
          <GuildMatchCardsSkeleton />
        ) : filtered.length === 0 ? (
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
                limitGold={capCopper === null ? null : maxCostGold}
              />
            ))}
          </ul>
        )}
      </section>
      {mode === "pve" && simQuery.isSuccess && craftingState.files !== null && (
        <GuildResistSection
          members={members}
          simulated={sim.simulated}
          craftingFiles={craftingState.files}
          itemsById={itemsState.status === "ready" ? itemsState.list.byId : NO_HELP_ITEMS}
          crafters={crafters}
          keep={keep}
          costOf={costOf}
          capCopper={capCopper}
          limitGold={capCopper === null ? null : maxCostGold}
          capLoading={capLoading}
          prices={prices ?? undefined}
        />
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGetGuildHelpQuery, useGetGuildSimQuery } from "../api/wowGuildApi";
import { helpEmptySlots, helpSlotFilter, pickHelpCards, rankHelpSlots } from "../lib/guild/helpRanking";
import { recipeSearchWaitSeconds } from "../lib/guild/recipeSearchWait";
import { splitSimMembers } from "../lib/guild/sim/splitSimMembers";
import { NO_HELP_ITEMS } from "../data/guild/guildHelpConfig";
import type { GuildHelpData, GuildHelpFailures } from "../types/guild/guildHelpData";
import type { GuildHelpFilters } from "../types/guild/guildHelpFilters";
import type { GuildHelpSlots } from "../types/guild/guildHelpSlots";
import type { SimMemberNote } from "../types/guild/sim/simMemberNote";
import { useAuctionPrices } from "./useAuctionPrices";
import { useClientItems } from "./useClientItems";
import { useGearData } from "./useGearData";
import { useHelpCraftingFiles } from "./useHelpCraftingFiles";
import { useRecipeSearchHold } from "./useRecipeSearchHold";

const NO_FAILURES: GuildHelpFailures = { help: false, crafting: false, items: false, sim: false };
const NO_SLOTS: GuildHelpSlots & { notes: SimMemberNote[] } = { enchant: [], gear: [], notes: [] };

interface GuildHelpOptions {
  /** After a 429, send no reads until the wait the server named has passed, then read again by itself (the phone). Off, a 429 is a failure like any other (the website). */
  holdOnRateLimit?: boolean;
}

/**
 * The Help each other tab's reads and what is made of them: the guild's gear and recipes, the stored simulations, the recipe files, the
 * item list and the gear sources, ranked on the device into cards.
 */
export function useGuildHelp(slug: string, filters: GuildHelpFilters, { holdOnRateLimit = false }: GuildHelpOptions = {}): GuildHelpData {
  const { mode, bySlug } = filters;
  const helpQuery = useGetGuildHelpQuery(slug);
  // Its last answer stays while a read after it fails, so the cards from before stay too.
  const isReady = !!helpQuery.data;
  const simQuery = useGetGuildSimQuery(slug);
  // Simulations are of PvE fights: PvP stays on quick picks.
  const simData = mode === "pve" ? simQuery.data : undefined;

  const craftingState = useHelpCraftingFiles(isReady);
  const itemsState = useClientItems(isReady);
  // For the stats an Equip spell gives, which the item list doesn't carry.
  const gearData = useGearData(isReady);
  const { prices } = useAuctionPrices();
  const { msLeft, hold } = useRecipeSearchHold();

  const helpWait = holdOnRateLimit ? recipeSearchWaitSeconds(helpQuery.error) : null;
  const simWait = holdOnRateLimit ? recipeSearchWaitSeconds(simQuery.error) : null;
  const handled = useRef<Set<unknown>>(new Set());
  useEffect(() => {
    for (const [error, seconds, isFetching] of [[helpQuery.error, helpWait, helpQuery.isFetching], [simQuery.error, simWait, simQuery.isFetching]] as const) {
      if (seconds === null || isFetching || handled.current.has(error)) continue;
      handled.current.add(error);
      hold(seconds);
    }
  }, [helpQuery.error, helpQuery.isFetching, helpWait, simQuery.error, simQuery.isFetching, simWait, hold]);

  // What was held reads again when the wait ends.
  const wasHeld = useRef(false);
  const { refetch: refetchHelp } = helpQuery;
  const { refetch: refetchSim } = simQuery;
  useEffect(() => {
    if (msLeft > 0) {
      wasHeld.current = true;
      return;
    }
    if (!wasHeld.current) return;
    wasHeld.current = false;
    if (helpWait !== null) void refetchHelp();
    if (simWait !== null) void refetchSim();
  }, [msLeft, helpWait, simWait, refetchHelp, refetchSim]);

  const [retrying, setRetrying] = useState<GuildHelpFailures>(NO_FAILURES);
  const failures: GuildHelpFailures = {
    help: (helpQuery.isError && helpWait === null) || retrying.help,
    crafting: craftingState.error,
    items: itemsState.status === "error" || gearData.status === "error",
    sim: mode === "pve" && ((simQuery.isError && simWait === null) || retrying.sim),
  };
  const members = useMemo(() => helpQuery.data?.members ?? [], [helpQuery.data]);
  const crafter = bySlug === null ? null : (members.find((m) => m.slug === bySlug) ?? null);
  // "Made by" someone: only their recipes count, so their best offer per slot shows even where a guild mate's is better.
  const crafters = useMemo(() => (crafter ? [crafter] : members), [crafter, members]);
  const sim = useMemo(() => splitSimMembers(members, simData), [members, simData]);

  const files = craftingState.files;
  const itemList = itemsState.status === "ready" ? itemsState.list : null;
  const gear = gearData.status === "ready" ? gearData.gear : null;
  const isDataLoading = itemsState.status === "loading" || gearData.status === "loading";
  const slots = useMemo(() => {
    if (!isReady || files === null || isDataLoading) return NO_SLOTS;
    return rankHelpSlots({ members, sim, craftingFiles: files, itemList, gear, crafters, isMadeByPicked: crafter !== null, mode });
  }, [isReady, files, isDataLoading, members, sim, itemList, gear, crafters, crafter, mode]);

  const keep = useMemo(() => helpSlotFilter(filters), [filters]);
  const picks = useMemo(() => pickHelpCards(slots, keep), [slots, keep]);
  const emptySlots = useMemo(() => {
    if (files === null || isDataLoading) return [];
    return helpEmptySlots({ members, slots, craftingFiles: files, itemList, filters, crafter });
  }, [files, isDataLoading, members, slots, itemList, filters, crafter]);

  const retry = useCallback(() => {
    // Only the two server reads wait out a 429; the recipe, item and gear loads are local files and read again at once.
    const isHeld = msLeft > 0;
    const readHelp = !isHeld && helpQuery.isError;
    const readSim = !isHeld && mode === "pve" && simQuery.isError;
    setRetrying({ help: readHelp, crafting: false, items: false, sim: readSim });
    const reads: Promise<unknown>[] = [];
    if (readHelp) reads.push(refetchHelp());
    if (readSim) reads.push(refetchSim());
    if (craftingState.error) craftingState.retry();
    if (itemsState.status === "error") itemsState.retry();
    if (gearData.status === "error") gearData.retry();
    void Promise.allSettled(reads).then(() => setRetrying(NO_FAILURES));
  }, [msLeft, helpQuery.isError, simQuery.isError, mode, refetchHelp, refetchSim, craftingState, itemsState, gearData]);

  const refresh = useCallback(async () => {
    if (msLeft > 0) return;
    await Promise.allSettled([refetchHelp(), refetchSim()]);
  }, [msLeft, refetchHelp, refetchSim]);

  return {
    members,
    crafter,
    crafters,
    sim,
    slots,
    totalSlots: slots.enchant.length + slots.gear.length,
    keep,
    picks,
    emptySlots,
    helped: new Set(picks.map((p) => p.best.beneficiary.slug)).size,
    isLoadingBase: helpQuery.isLoading || (helpWait !== null && msLeft === 0 && !helpQuery.data) || files === null || (isReady && isDataLoading),
    isSimLoading: mode === "pve" && simQuery.isLoading,
    failures,
    retrying,
    retry,
    msLeft,
    prices,
    craftingFiles: files,
    itemsById: itemList?.byId ?? NO_HELP_ITEMS,
    refresh,
  };
}

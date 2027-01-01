import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_RESIST_TEXT, RESIST_SCHOOL_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { useGuildResistRoute } from "@mygamingassistant/api-client/wow/hooks/useGuildResistRoute";
import { useRetryableLoad } from "@mygamingassistant/api-client/wow/hooks/useRetryableLoad";
import { useGuildHelp } from "@mygamingassistant/api-client/wow/hooks/useGuildHelp";
import { useGuildHelpFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildHelpFilters";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { helpPickKey } from "@mygamingassistant/api-client/wow/lib/guild/helpRanking";
import { guildWaitText } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
import { loadResistFights } from "@mygamingassistant/api-client/wow/lib/guild/sim/loadResistFights";
import { hasResistResults } from "@mygamingassistant/api-client/wow/lib/guild/sim/hasResistResults";
import { resistPicks } from "@mygamingassistant/api-client/wow/lib/guild/sim/resistPicks";
import type { SimResistSchool } from "@mygamingassistant/api-client/wow/types/guild/sim/simResistSchool";
import { SectionError, useAnnouncement, useRefresh, useTheme } from "@platform/mobile";
import { useCallback, useDeferredValue, useMemo, useState, type ReactElement } from "react";
import { FlatList, Text, View } from "react-native";
import { GUILD_COUNT_ANNOUNCE_DELAY_MS, GUILD_LIST_WINDOW, GUILD_STALE_OPACITY, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import { helpFilterCount, helpFiltersKey } from "../../../../utils/guildHelpFilterSummary";
import type { GuildHelpFilters as Filters } from "@mygamingassistant/api-client/wow/types/guild/guildHelpFilters";
import { useValidHelpFilters } from "../../../../hooks/useValidHelpFilters";
import ListEmptyWithClear from "../../shared/ListEmptyWithClear";
import WowScreenFooter from "../../shared/WowScreenFooter";
import GuildHelpCard from "./GuildHelpCard";
import GuildHelpEmptySlots from "./GuildHelpEmptySlots";
import GuildHelpFilters from "./GuildHelpFilters";
import GuildHelpSkeleton from "./GuildHelpSkeleton";
import GuildHelpStatus from "./GuildHelpStatus";
import GuildHelpViews from "./GuildHelpViews";
import GuildResistHeader from "./GuildResistHeader";
import { HelpOpenContext } from "./helpOpenContext";

interface GuildHelpProps {
  slug: string;
  /** What sits above the filters in the list: the banner, notices and tabs. */
  header: ReactElement;
  /** Pulling to refresh checks the guild again, then the tab's own reads. */
  onRefreshGuild: () => Promise<unknown>;
}

/**
 * The Help each other tab: what members can make for each other, as cards in a windowed list under the filters (kept in the route). The ranking is
 * done on the phone from the guild's gear and recipes, and from the stored simulations for level 60 members in PvE. A second view, Resistance fights
 * (`?help_view=resist`), ranks the same cards by one boss fight per school; it is PvE only, so it reads the PvE results whatever the link's score mode
 * says, and leaves that mode in the route for the upgrades. A 429 holds the reads back for the wait the server named, then reads again by itself.
 */
export default function GuildHelp({ slug, header, onRefreshGuild }: GuildHelpProps) {
  const { colors, spacing } = useTheme();
  const [urlFilters, change] = useGuildHelpFilters();
  const [route, setRoute] = useGuildResistRoute();
  // The fights are PvE and every member in them is at the cap, so those two controls don't apply there; the route keeps what the link said.
  // Built from the five fields, not the parsed object, so a change of school (which rewrites the route) is not mistaken for a new ranking.
  const { type, mode, maxLevelOnly, bySlug, forSlug } = urlFilters;
  const filters = useMemo<Filters>(
    () => (route.isResist ? { type, mode: "pve", maxLevelOnly: false, bySlug, forSlug } : { type, mode, maxLevelOnly, bySlug, forSlug }),
    [route.isResist, type, mode, maxLevelOnly, bySlug, forSlug],
  );
  const fights = useRetryableLoad(route.isResist ? loadResistFights : null);
  // The count is read out for what the reader changed, never for the tab opening.
  const [hasChanged, setHasChanged] = useState(false);
  const update = useCallback(
    (patch: Partial<Filters>) => {
      setHasChanged(true);
      change(patch);
    },
    [change],
  );
  // The chips answer at once; the ranking follows, with the cards before it dimmed.
  const settled = useDeferredValue(filters);
  const isRanking = settled !== filters;
  const help = useGuildHelp(slug, settled, { holdOnRateLimit: true });
  const { craftingFiles, crafters, isSimLoaded, itemsById, keep, members: helpMembers, sim: helpSim } = help;
  const resistCards = useMemo(
    () => (route.isResist && isSimLoaded && craftingFiles !== null ? resistPicks(route.school, helpMembers, helpSim.simulated, craftingFiles, itemsById, crafters, keep) : []),
    [route.isResist, route.school, isSimLoaded, craftingFiles, helpMembers, helpSim.simulated, itemsById, crafters, keep],
  );
  const cards = route.isResist ? resistCards : help.picks;
  const pickView = useCallback(
    (isResist: boolean) => {
      setHasChanged(true);
      setRoute({ isResist });
    },
    [setRoute],
  );
  const pickSchool = useCallback(
    (school: SimResistSchool) => {
      setHasChanged(true);
      setRoute({ school });
    },
    [setRoute],
  );
  useValidHelpFilters(filters, help.members, change);
  const { refreshControl } = useRefresh(async () => {
    // The guild's own read shares the server's one limit with the two this tab holds back, so it waits too.
    if (help.msLeft > 0) return;
    await onRefreshGuild();
    await help.refresh();
  }, null);
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(new Set());
  // A card is the same member and slot in both views, so a fold's key names the view too: opening one doesn't open its twin.
  const folds = useMemo(() => {
    const scoped = (key: string) => (route.isResist ? `view-resist:${key}` : key);
    return {
      isOpen: (key: string) => openFolds.has(scoped(key)),
      toggle: (key: string) =>
        setOpenFolds((current) => {
          const next = new Set(current);
          if (!next.delete(scoped(key))) next.add(scoped(key));
          return next;
        }),
    };
  }, [openFolds, route.isResist]);

  const { failures, members, msLeft } = help;
  const hasMembers = members.length > 0;
  const isShowingCards = hasMembers && !failures.crafting && !failures.items && !help.isLoadingBase;
  const isSettled = isShowingCards && !isRanking && !help.isSimLoading;
  // The countdown is for the eye; a screen reader is told once that reads are held back.
  useAnnouncement(msLeft > 0 ? GUILD_HELP_PHONE_COPY.heldAnnouncement : undefined, "polite");
  // The fights leave the score mode and the level filter alone: what the reader chose for the upgrades stays.
  const clearFilters = useCallback(
    () => update(route.isResist ? { type: "all", bySlug: null, forSlug: null } : { type: "all", mode: "pve", maxLevelOnly: false, bySlug: null, forSlug: null }),
    [route.isResist, update],
  );
  const canClear = filters.type !== "all" || helpFilterCount(filters) > 0;
  const countLine = route.isResist ? GUILD_RESIST_PHONE_COPY.resultsCount(RESIST_SCHOOL_LABELS[route.school], cards.length) : GUILD_HELP_PHONE_COPY.resultsCount(cards.length);
  useAnnouncement(isSettled && hasChanged && (!route.isResist || isSimLoaded) ? countLine : undefined, "polite", { delayMs: GUILD_COUNT_ANNOUNCE_DELAY_MS, repeatKey: helpFiltersKey(filters, route.isResist ? route.school : "") });

  function heldLine(): ReactElement {
    return (
      <Text style={{ color: colors.mutedForeground }} testID={GUILD_TEST_IDS.helpHeld}>
        {GUILD_HELP_PHONE_COPY.held(guildWaitText(msLeft))}
      </Text>
    );
  }

  function problem(): ReactElement | null {
    const retry = { isRetrying: help.retrying.help, onRetry: help.retry, retryLabel: GUILD_NOTICE_COPY.retry, retryingLabel: GUILD_NOTICE_COPY.retrying };
    if (!hasMembers && failures.help) {
      return (
        <View style={{ gap: spacing.sm }} testID={GUILD_TEST_IDS.helpProblem}>
          <SectionError {...retry} message={GUILD_HELP_PROBLEM} />
          {msLeft > 0 ? heldLine() : null}
        </View>
      );
    }
    if (!hasMembers && msLeft > 0 && !failures.help) return heldLine();
    if (failures.crafting || failures.items) {
      return <View testID={GUILD_TEST_IDS.helpProblem}><SectionError {...retry} message={failures.crafting ? GUILD_HELP_PHONE_COPY.craftingProblem : GUILD_HELP_PHONE_COPY.itemsProblem} /></View>;
    }
    return null;
  }

  function resistEmptyMessage(forName: (typeof members)[number] | null | undefined): string {
    if (forName && forName.level < MAX_LEVEL) return GUILD_RESIST_PHONE_COPY.notLevelCap(memberFullName(forName), MAX_LEVEL);
    return hasResistResults(route.school, helpSim.simulated) ? GUILD_RESIST_TEXT.noneForFilter : GUILD_RESIST_TEXT.noResults;
  }

  function empty(): ReactElement | undefined {
    // The guild's gear came back with nobody in it: say so, rather than leave the tab blank.
    if (!hasMembers && !help.isLoadingBase && !failures.help && msLeft === 0) {
      return (
        <View testID={GUILD_TEST_IDS.helpEmpty}>
          <ListEmptyWithClear clearLabel={null} message={GUILD_HELP_PHONE_COPY.noMembers} onClear={clearFilters} />
        </View>
      );
    }
    if (!isShowingCards) return undefined;
    if (help.isSimLoading || isRanking) return <GuildHelpSkeleton cardsOnly />;
    // Until the simulation is in, its banner (failed) or the wait line (held back) says why there is nothing: an empty list would blame the filters.
    if (route.isResist && !isSimLoaded) return undefined;
    const forName = filters.forSlug === null ? null : members.find((member) => member.slug === filters.forSlug);
    let message: string = GUILD_HELP_TEXT.noneForFilter;
    if (route.isResist) message = resistEmptyMessage(forName);
    else if (help.totalSlots === 0) message = help.crafter ? GUILD_HELP_TEXT.madeByNone(memberFullName(help.crafter)) : GUILD_HELP_TEXT.noneAtAll;
    else if (forName) message = GUILD_HELP_PHONE_COPY.noneForMember(memberFullName(forName));
    else if (filters.maxLevelOnly) message = GUILD_HELP_PHONE_COPY.noneForLevel;
    return (
      <View testID={GUILD_TEST_IDS.helpEmpty}>
        <ListEmptyWithClear clearLabel={canClear ? GUILD_HELP_PHONE_COPY.clearFilters : null} message={message} onClear={clearFilters} />
      </View>
    );
  }

  const blocking = problem();
  const isFirstLoad = !hasMembers && blocking === null && help.isLoadingBase;
  const extraData = useMemo(() => [folds, help.prices, isRanking], [folds, help.prices, isRanking]);

  return (
    <HelpOpenContext.Provider value={folds}>
      <FlatList
        ListEmptyComponent={blocking ?? (isFirstLoad || (hasMembers && help.isLoadingBase) ? <GuildHelpSkeleton /> : empty())}
        ListFooterComponent={
          <View style={{ gap: spacing.lg, paddingTop: spacing.lg }}>
            {isShowingCards && !isRanking && !route.isResist ? <GuildHelpEmptySlots slots={help.emptySlots} /> : null}
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            {header}
            {isShowingCards ? (
              <>
                <GuildHelpViews isResist={route.isResist} onPick={pickView} />
                <GuildHelpFilters filters={filters} isPveOnly={route.isResist} members={members} onChange={update} />
                <GuildHelpStatus filters={filters} help={help} isResist={route.isResist} />
                {route.isResist ? (
                  <GuildResistHeader fights={fights} onSchool={pickSchool} route={route} wasPvpLink={urlFilters.mode === "pvp"} />
                ) : null}
              </>
            ) : null}
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
        data={isShowingCards && !help.isSimLoading ? cards : []}
        extraData={extraData}
        {...GUILD_LIST_WINDOW}
        keyExtractor={helpPickKey}
        refreshControl={refreshControl}
        renderItem={({ item }: { item: (typeof cards)[number] }) => (
          <View style={{ opacity: isRanking ? GUILD_STALE_OPACITY : 1 }}>
            <GuildHelpCard pick={item} prices={help.prices} />
          </View>
        )}
        style={{ backgroundColor: colors.background }}
        testID={GUILD_TEST_IDS.help}
      />
    </HelpOpenContext.Provider>
  );
}

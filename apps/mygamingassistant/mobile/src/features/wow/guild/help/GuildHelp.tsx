import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { useGuildHelp } from "@mygamingassistant/api-client/wow/hooks/useGuildHelp";
import { useGuildHelpFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildHelpFilters";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { helpPickKey } from "@mygamingassistant/api-client/wow/lib/guild/helpRanking";
import { guildWaitText } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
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
 * done on the phone from the guild's gear and recipes, and from the stored simulations for level 60 members in PvE. A 429 holds the reads back for
 * the wait the server named, then reads again by itself.
 */
export default function GuildHelp({ slug, header, onRefreshGuild }: GuildHelpProps) {
  const { colors, spacing } = useTheme();
  const [filters, change] = useGuildHelpFilters();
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
  useValidHelpFilters(filters, help.members, change);
  const { refreshControl } = useRefresh(async () => {
    // The guild's own read shares the server's one limit with the two this tab holds back, so it waits too.
    if (help.msLeft > 0) return;
    await onRefreshGuild();
    await help.refresh();
  }, null);
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(new Set());
  const folds = useMemo(
    () => ({
      isOpen: (key: string) => openFolds.has(key),
      toggle: (key: string) =>
        setOpenFolds((current) => {
          const next = new Set(current);
          if (!next.delete(key)) next.add(key);
          return next;
        }),
    }),
    [openFolds],
  );

  const { failures, members, picks, msLeft } = help;
  const hasMembers = members.length > 0;
  const isShowingCards = hasMembers && !failures.crafting && !failures.items && !help.isLoadingBase;
  const isSettled = isShowingCards && !isRanking && !help.isSimLoading;
  // The countdown is for the eye; a screen reader is told once that reads are held back.
  useAnnouncement(msLeft > 0 ? GUILD_HELP_PHONE_COPY.heldAnnouncement : undefined, "polite");
  const clearFilters = useCallback(() => update({ type: "all", mode: "pve", maxLevelOnly: false, bySlug: null, forSlug: null }), [update]);
  const canClear = filters.type !== "all" || helpFilterCount(filters) > 0;
  useAnnouncement(isSettled && hasChanged ? GUILD_HELP_PHONE_COPY.resultsCount(picks.length) : undefined, "polite", { delayMs: GUILD_COUNT_ANNOUNCE_DELAY_MS, repeatKey: helpFiltersKey(filters) });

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
    const forName = filters.forSlug === null ? null : members.find((member) => member.slug === filters.forSlug);
    let message: string = GUILD_HELP_TEXT.noneForFilter;
    if (help.totalSlots === 0) message = help.crafter ? GUILD_HELP_TEXT.madeByNone(memberFullName(help.crafter)) : GUILD_HELP_TEXT.noneAtAll;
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
            {isShowingCards && !isRanking ? <GuildHelpEmptySlots slots={help.emptySlots} /> : null}
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            {header}
            {isShowingCards ? (
              <>
                <GuildHelpFilters filters={filters} members={members} onChange={update} />
                <GuildHelpStatus filters={filters} help={help} />
              </>
            ) : null}
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
        data={isShowingCards && !help.isSimLoading ? picks : []}
        extraData={extraData}
        {...GUILD_LIST_WINDOW}
        keyExtractor={helpPickKey}
        refreshControl={refreshControl}
        renderItem={({ item }: { item: (typeof picks)[number] }) => (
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

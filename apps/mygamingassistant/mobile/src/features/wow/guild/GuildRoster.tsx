import { GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { useGuildMemberFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildMemberFilters";
import { professionCounts } from "@mygamingassistant/api-client/wow/lib/guild/guildMemberProfessions";
import { classCounts, filterMembers, filtersFromParams, sortMembers, withKnownChoices, withProfession } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildMemberFiltersChange } from "@mygamingassistant/api-client/wow/types/guild/guildMemberFiltersChange";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";
import { useTheme } from "@platform/mobile";
import { useCallback, useDeferredValue, useMemo, useState, type ComponentProps, type ReactElement } from "react";
import { FlatList, Keyboard, Text, View } from "react-native";
import { GUILD_COUNT_ANNOUNCE_DELAY_MS, GUILD_LIST_WINDOW, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import { renderGuildListScroll } from "./GuildListScroll";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import WowScreenFooter from "../shared/WowScreenFooter";
import GuildMemberRow from "./GuildMemberRow";
import GuildProfessionChips from "./GuildProfessionChips";
import GuildRosterControls from "./GuildRosterControls";

interface GuildRosterProps {
  members: readonly GuildMember[];
  rosterUpdatedAt: string | null;
  /** Each member's guild titles, by slug. */
  titles: ReadonlyMap<string, readonly GuildTitle[]>;
  /** What sits above the roster in the list: the banner, notices and tabs. */
  header: ReactElement;
  refreshControl: ComponentProps<typeof FlatList>["refreshControl"];
}

/** The Roster tab: profession chips, the member search with its filters and sort, how many match, then the members as cards in a windowed list. */
export default function GuildRoster({ members, rosterUpdatedAt, titles, header, refreshControl }: GuildRosterProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [urlFilters, setFilters] = useGuildMemberFilters();
  const [text, setText] = useLinkedQuery(urlFilters.query);
  // The count is read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);
  const classes = useMemo(() => classCounts(members), [members]);
  const professions = useMemo(() => professionCounts(members), [members]);
  const known = useCallback<GuildMemberFiltersChange>(
    (current) => withKnownChoices(current, classes.map(([name]) => name), professions.map((p) => p.id)),
    [classes, professions],
  );
  const filters = useMemo(() => known(urlFilters), [known, urlFilters]);
  const change = useCallback(
    (next: GuildMemberFiltersChange) => {
      setHasInteracted(true);
      setFilters((current) => next(known(current)));
    },
    [setFilters, known],
  );
  // The field takes each letter at once; the cards follow when there's time. What is typed is never written back to the route.
  const searched = useDeferredValue(text);
  const deferred = useDeferredValue(filters);
  const shown = useMemo(() => sortMembers(filterMembers(members, { ...deferred, query: searched }), deferred), [members, deferred, searched]);
  const count = GUILD_ROSTER_COPY.showing(shown.length, members.length);
  useFilterCountAnnouncement(JSON.stringify([searched.trim(), deferred]), count, GUILD_COUNT_ANNOUNCE_DELAY_MS, hasInteracted);

  const hasQuery = text.trim() !== "";
  const hasFilters = Boolean(filters.className || filters.minLevel || filters.profession);

  function type(next: string) {
    setHasInteracted(true);
    setText(next);
  }

  function clearSearch() {
    type("");
    change((current) => ({ ...current, query: "" }));
  }

  /** Drops the search words (a link's too), the filters and the sort. */
  function clearAll() {
    Keyboard.dismiss();
    setHasInteracted(true);
    setText("");
    change(() => filtersFromParams(new URLSearchParams()));
  }

  const pickProfession = (profession: GuideProfession | "") => change((current) => withProfession(current, profession));

  return (
    <FlatList
      ListEmptyComponent={<ListEmptyWithClear clearLabel={clearSearchLabel(hasQuery, hasFilters)} message={GUILD_ROSTER_COPY.noMatch} onClear={clearAll} />}
      ListFooterComponent={
        <View style={{ gap: spacing.lg, paddingTop: spacing.lg }}>
          {shown.length > 0 ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{GUILD_ROSTER_COPY.rankNote}</Text> : null}
          <WowScreenFooter />
        </View>
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          {header}
          {/* Edge to edge: the row slides under the screen's padding. */}
          <View style={{ marginHorizontal: -spacing.lg }}>
            <GuildProfessionChips onChange={pickProfession} professions={professions} total={members.length} value={filters.profession} />
          </View>
          <GuildRosterControls classes={classes} filters={filters} onChange={change} onClearSearch={clearSearch} onText={type} text={text} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={GUILD_TEST_IDS.count}>
            {count}
          </Text>
        </View>
      }
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
      data={shown}
      renderScrollComponent={renderGuildListScroll}
      {...GUILD_LIST_WINDOW}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      keyExtractor={(member) => member.slug}
      refreshControl={refreshControl}
      renderItem={({ item }) => <GuildMemberRow member={item} profession={deferred.profession} rosterUpdatedAt={rosterUpdatedAt} titles={titles.get(item.slug)} />}
      style={{ backgroundColor: colors.background }}
      testID={GUILD_TEST_IDS.roster}
    />
  );
}

import { REPUTATION_NOTE } from "@mygamingassistant/api-client/wow/data/reputation/reputationNote";
import { REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useReputationFilters } from "@mygamingassistant/api-client/wow/hooks/useReputationFilters";
import { useReputationProfessions } from "@mygamingassistant/api-client/wow/hooks/useReputationProfessions";
import { buildReputationView } from "@mygamingassistant/api-client/wow/lib/reputation/buildReputationView";
import { classItemScore } from "@mygamingassistant/api-client/wow/lib/reputation/classItemScore";
import type { ReputationLoaded } from "@mygamingassistant/api-client/wow/types/reputation/reputationLoaded";
import type { RewardViewer } from "@mygamingassistant/api-client/wow/types/reputation/rewardViewer";
import { useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { ITEMS_LIST_WINDOW } from "../../../constants/wowItems";
import { REPUTATION_COUNT_ANNOUNCE_DELAY_MS, REPUTATION_MESSAGES, REPUTATION_TEST_ID, REPUTATION_TEST_IDS, reputationNoteParagraphs } from "../../../constants/wowReputation";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import FactionRewardsCard from "./FactionRewardsCard";
import ReputationFilters from "./ReputationFilters";

/** The loaded screen, a windowed list of faction cards under the About row, the filters and the count. */
export default function ReputationList({ data, items, equipStats }: ReputationLoaded) {
  const { colors, spacing, fontSize } = useTheme();
  const [player] = usePlayerSettings();
  const [professions, setProfessions] = useReputationProfessions();
  const { filters, update } = useReputationFilters();
  const viewer: RewardViewer = useMemo(() => ({ classId: player.classId, faction: player.faction, professions }), [player.classId, player.faction, professions]);
  const view = useMemo(
    () => buildReputationView(data, items, viewer, filters, classItemScore(viewer.classId, items.clientBuild, equipStats)),
    [data, items, equipStats, viewer, filters],
  );
  // The count is read out for what the reader changed, not when the screen opens.
  const key = JSON.stringify([viewer, filters]);
  const [openedWith] = useState(key);
  const countText = [REPUTATION_MESSAGES.rewards(view.shown), view.otherSide > 0 ? REPUTATION_TEXT.otherSide(view.otherSide) : ""].filter(Boolean).join(" · ");
  useFilterCountAnnouncement(key, countText, REPUTATION_COUNT_ANNOUNCE_DELAY_MS, key !== openedWith);

  return (
    <FlatList
      ListEmptyComponent={
        <View style={{ padding: spacing.md }} testID={REPUTATION_TEST_IDS.empty}>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{REPUTATION_TEXT.empty}</Text>
        </View>
      }
      ListFooterComponent={
        <View style={{ paddingTop: spacing.sm }}>
          <WowScreenFooter />
        </View>
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AboutPageRow paragraphs={reputationNoteParagraphs()} title={REPUTATION_NOTE.summary} />
          <ReputationFilters factions={view.factions} filters={filters} onChange={update} onProfessionsChange={setProfessions} professions={professions} tagCounts={view.tagCounts} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={REPUTATION_TEST_IDS.count}>
            {countText}
          </Text>
        </View>
      }
      contentContainerStyle={{ padding: spacing.lg }}
      data={view.groups}
      removeClippedSubviews
      {...ITEMS_LIST_WINDOW}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      keyExtractor={(group) => String(group.faction.id)}
      renderItem={({ item }) => <FactionRewardsCard faction={viewer.faction} group={item} />}
      style={{ backgroundColor: colors.background }}
      testID={REPUTATION_TEST_ID}
    />
  );
}

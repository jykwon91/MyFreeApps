import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { questClassesText, questLevelText, questSharingText, questStepText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/questProvenance";
import type { QuestPageResult } from "@mygamingassistant/api-client/wow/types/quests/questPageResult";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { QUEST_TEST_IDS, QUESTS_MESSAGES } from "../../../constants/wowQuests";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** The quest's title with where it comes from, "Level 24 · from level 20 · Alliance · Mage only", its sharing and step chips, and its number. */
interface QuestHeaderProps {
  quest: QuestPageResult;
}

export default function QuestHeader({ quest }: QuestHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const classes = questClassesText(quest);
  const faction = quest.side === FACTION.neutral ? QUESTS_MESSAGES.bothFactions : FACTION_NAME[quest.side];
  const meta = [questLevelText(quest), faction, classes ? QUESTS_MESSAGES.classOnly(classes) : null].filter(Boolean).join(" · ");
  const step = questStepText(quest);
  const sharing = quest.shareable === null ? null : questSharingText(quest).badge;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={QUEST_TEST_IDS.title}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
          {quest.title}
        </Text>
        <ProvenanceBadge {...questProvenance(quest.seenOn)} />
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={QUEST_TEST_IDS.meta}>
        {meta}
      </Text>
      {sharing || step ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }} testID={QUEST_TEST_IDS.chips}>
          {sharing ? <Chip label={sharing} /> : null}
          {step ? <Chip label={step} /> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{QUESTS_MESSAGES.questNumber(quest.id)}</Text>
        <ProvenanceBadge provenance={PROVENANCE.client} />
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{QUESTS_MESSAGES.inGameFiles}</Text>
      </View>
    </View>
  );
}

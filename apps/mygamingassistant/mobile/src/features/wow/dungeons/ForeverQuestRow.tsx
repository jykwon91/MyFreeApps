import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { foreverQuestRewardSummary, reputationText, standingText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeForeverQuest";
import { questLevelText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import type { ForeverDungeonQuest } from "@mygamingassistant/api-client/wow/types/dungeons/foreverDungeonQuest";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import { QUESTS_MESSAGES } from "../../../constants/wowQuests";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import QuestRewards from "../quests/QuestRewards";

/**
 * One quest of a dungeon Forever added (Blizzard's Game Data API): title, the level when the game has been seen showing it, who may
 * take it and what it gives. It has no page of its own, so it opens in place to its text, the standing it needs and its rewards.
 */
export default function ForeverQuestRow({ quest }: { quest: ForeverDungeonQuest }) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const iconFile = useWowIconFile();
  const icons = iconFile.status === "ready" ? iconFile.data : null;
  const copy = DUNGEONS_MESSAGES.foreverQuests;
  const who = quest.side === FACTION.neutral ? copy.bothFactions : FACTION_NAME[quest.side];
  const line = [quest.seen ? questLevelText(quest.seen) : null, who, foreverQuestRewardSummary(quest)].filter(Boolean).join(" · ");
  const chips = [quest.type, quest.repeatable ? copy.repeatable : null, ...quest.classes, quest.seen ? QUESTS_MESSAGES.seen : null].filter((chip): chip is string => Boolean(chip));
  const hasRewards = quest.items.length > 0 || quest.reputations.length > 0 || quest.spell !== null;
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ borderTopWidth: 1, borderColor: colors.border }} testID={DUNGEON_TEST_IDS.quest}>
      <Pressable
        accessibilityLabel={QUESTS_MESSAGES.rowLabel(quest.title, line, chips)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(!isOpen)}
        style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm }}
      >
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{quest.title}</Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{line}</Text>
          {chips.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
              {chips.map((chip) => (
                <Chip key={chip} label={chip} />
              ))}
            </View>
          ) : null}
        </View>
        <Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />
      </Pressable>
      {isOpen ? (
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          {quest.description ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{quest.description}</Text> : null}
          {quest.needsReputation.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", columnGap: spacing.sm }}>
                <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{copy.needs}</Text>
                <ProvenanceBadge provenance={PROVENANCE.published} />
              </View>
              {quest.needsReputation.map((needs) => (
                <Text key={`${needs.faction}-${needs.standing}`} style={{ fontSize: fontSize.md, color: colors.foreground }}>{standingText(needs)}</Text>
              ))}
            </View>
          ) : null}
          {hasRewards ? (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", columnGap: spacing.sm }}>
                <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{copy.rewards}</Text>
                <ProvenanceBadge provenance={PROVENANCE.published} />
              </View>
              <QuestRewards choices={quest.itemsChoice ? quest.items : []} icons={icons} rewards={quest.itemsChoice ? [] : quest.items} />
              {quest.reputations.map((reputation) => (
                <Text key={`${reputation.faction}-${reputation.amount}`} style={{ fontSize: fontSize.md, color: colors.foreground }}>{reputationText(reputation)}</Text>
              ))}
              {quest.spell ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{`${copy.spell}: ${quest.spell}`}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

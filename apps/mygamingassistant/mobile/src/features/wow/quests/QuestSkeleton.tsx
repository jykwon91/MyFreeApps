import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { QUEST_SKELETON_FACTS, QUEST_TEST_IDS, QUESTS_MESSAGES } from "../../../constants/wowQuests";

/** Stands in for the quest page: its title, its level line, its chips, then four fact blocks (a heading and a line each). */
export default function QuestSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={QUESTS_MESSAGES.loadingQuest} style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <View testID={QUEST_TEST_IDS.title}>
          <Skeleton height={fontSize.xl} width="65%" />
        </View>
        <View testID={QUEST_TEST_IDS.meta}>
          <Skeleton height={fontSize.sm} width="50%" />
        </View>
        <View testID={QUEST_TEST_IDS.chips}>
          <Skeleton height={fontSize.lg} width="35%" />
        </View>
      </View>
      {Array.from({ length: QUEST_SKELETON_FACTS }, (_, index) => (
        <View key={index} style={card} testID={QUEST_TEST_IDS.fact}>
          <Skeleton height={fontSize.lg} width="35%" />
          <Skeleton height={fontSize.md} width="70%" />
        </View>
      ))}
    </LoadingRegion>
  );
}

import { LoadingButton, useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text, View } from "react-native";
import { QUEST_TEST_IDS, QUESTS_MESSAGES, QUESTS_PATH } from "../../../constants/wowQuests";

/** A link to no quest, or one we haven't indexed. It offers the quest search, which replaces this screen so Back doesn't land on the bad link. */
export default function QuestNotFound() {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: spacing.md }} testID={QUEST_TEST_IDS.notFound}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {QUESTS_MESSAGES.notFoundTitle}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{QUESTS_MESSAGES.notFoundMessage}</Text>
      <LoadingButton onPress={() => router.replace(QUESTS_PATH as Href)} variant="secondary">
        {QUESTS_MESSAGES.searchQuests}
      </LoadingButton>
    </View>
  );
}

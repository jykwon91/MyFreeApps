import { LoadingButton, useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES, DUNGEONS_PAGE_PATH } from "../../../constants/wowDungeons";

/** A link that names no dungeon we list. It offers the dungeon list, which replaces this screen so Back doesn't land on the bad link. */
export default function DungeonNotFound() {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: spacing.md }} testID={DUNGEON_TEST_IDS.notFound}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {DUNGEONS_MESSAGES.notFoundTitle}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{DUNGEONS_MESSAGES.notFoundMessage}</Text>
      <LoadingButton onPress={() => router.replace(DUNGEONS_PAGE_PATH as Href)} variant="secondary">
        {DUNGEONS_MESSAGES.seeEvery}
      </LoadingButton>
    </View>
  );
}

import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_PAGE_PATH, FOOD_TEST_IDS } from "../../../constants/wowFood";

/** A link that names no food we list. It offers the picker, which replaces this screen so Back doesn't land on the bad link. */
export default function FoodNotFound() {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  useAnnouncement(FOOD_MESSAGES.notFoundTitle, "polite");
  return (
    <View style={{ gap: spacing.md }} testID={FOOD_TEST_IDS.notFound}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {FOOD_MESSAGES.notFoundTitle}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{FOOD_MESSAGES.notFoundMessage}</Text>
      <LoadingButton onPress={() => router.replace(FOOD_PAGE_PATH as Href)} variant="secondary">
        {FOOD_MESSAGES.seeEvery}
      </LoadingButton>
    </View>
  );
}

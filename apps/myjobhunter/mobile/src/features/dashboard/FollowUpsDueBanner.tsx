import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { MIN_TOUCH_TARGET, SectionError, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import type { FollowUpsDueBannerProps } from "../../types/FollowUpsDueBannerProps";

/** "N follow-ups due today", opening them. Nothing at all when none are. */
export default function FollowUpsDueBanner({ count, isError, onRetry, onOpen }: FollowUpsDueBannerProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (count === undefined && isError) {
    return (
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
        <SectionError message={MESSAGES.dueCheckFailed} onRetry={onRetry} retryLabel={MESSAGES.retry} />
      </View>
    );
  }
  if (!count) return null;
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
      <Pressable
        accessibilityHint={PHONE_PEOPLE_MESSAGES.dueHint}
        accessibilityRole="button"
        onPress={onOpen}
        style={{
          minHeight: MIN_TOUCH_TARGET,
          justifyContent: "center",
          paddingHorizontal: spacing.md,
          borderWidth: 1,
          borderColor: colors.destructive,
          borderRadius: radius.md,
          backgroundColor: colors.card,
        }}
      >
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{MESSAGES.dueCount(count)}</Text>
      </Pressable>
    </View>
  );
}

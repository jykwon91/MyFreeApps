import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_MESSAGES, RAID_TEST_IDS } from "../../../constants/wowRaid";

interface RaidLoadFailureProps {
  message: string;
  isRetrying: boolean;
  onRetry: () => void;
}

/** The raid couldn't be read: what happened, and a try-again that stays where it is. */
export default function RaidLoadFailure({ message, isRetrying, onRetry }: RaidLoadFailureProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={RAID_TEST_IDS.failure}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {RAID_PAGE_COPY.loadErrorTitle}
      </Text>
      <SectionError isRetrying={isRetrying} message={message} onRetry={async () => onRetry()} retryLabel={RAID_MESSAGES.retry} retryingLabel={RAID_MESSAGES.retrying} />
    </View>
  );
}

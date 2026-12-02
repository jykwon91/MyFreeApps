import { SUPPORT_MESSAGES } from "@platform/core/constants/support";
import { ScrollView, Text } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { SupportScreenProps } from "../types/SupportScreenProps";
import SupportDonate from "./SupportDonate";
import SupportTransparency from "./SupportTransparency";
import SupportVideo from "./SupportVideo";

/** The website's Support page: why the apps are free, what they cost to run this month, and how to chip in. */
export default function SupportScreen({ apiBaseUrl, kofiUrl, youtubeVideoId, showTransparency = true }: SupportScreenProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
    >
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }}>
        {SUPPORT_MESSAGES.heading}
      </Text>
      <SupportVideo youtubeVideoId={youtubeVideoId} />
      {showTransparency ? <SupportTransparency apiBaseUrl={apiBaseUrl} /> : null}
      <SupportDonate kofiUrl={kofiUrl} />
    </ScrollView>
  );
}

import { SUPPORT_MESSAGES } from "@platform/core/constants/support";
import { youtubeWatchUrl } from "@platform/core/utils/support/youtubeWatchUrl";
import { Text, View } from "react-native";
import { LINK_MESSAGES } from "../constants/links";
import { useOpenLink } from "../hooks/useOpenLink";
import { useTheme } from "../theme/useTheme";
import type { SupportVideoProps } from "../types/SupportVideoProps";
import LoadingButton from "./LoadingButton";

/** The story behind the apps: a button that plays the video on YouTube, or a note that it's coming. */
export default function SupportVideo({ youtubeVideoId }: SupportVideoProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const openLink = useOpenLink();

  if (!youtubeVideoId) {
    return (
      <View
        style={{ alignItems: "center", justifyContent: "center", padding: spacing.xl, borderRadius: radius.md, backgroundColor: colors.muted }}
      >
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, textAlign: "center" }}>{SUPPORT_MESSAGES.videoComingSoon}</Text>
      </View>
    );
  }

  return (
    <LoadingButton accessibilityHint={LINK_MESSAGES.opensBrowser} onPress={() => openLink(youtubeWatchUrl(youtubeVideoId))} variant="secondary">
      {SUPPORT_MESSAGES.videoTitle}
    </LoadingButton>
  );
}

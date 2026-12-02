import { SUPPORT_MESSAGES } from "@platform/core/constants/support";
import { Text, View } from "react-native";
import { LINK_MESSAGES } from "../constants/links";
import { useOpenLink } from "../hooks/useOpenLink";
import { useTheme } from "../theme/useTheme";
import type { SupportDonateProps } from "../types/SupportDonateProps";
import LoadingButton from "./LoadingButton";

/** The donate call to action. Ko-fi is another site, so the button opens it in the browser. */
export default function SupportDonate({ kofiUrl }: SupportDonateProps) {
  const { colors, spacing, fontSize } = useTheme();
  const openLink = useOpenLink();
  const noteStyle = { color: colors.mutedForeground, fontSize: fontSize.sm, textAlign: "center" } as const;

  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "700" }}>
        {SUPPORT_MESSAGES.donateHeading}
      </Text>
      <Text style={noteStyle}>{SUPPORT_MESSAGES.donateBlurb}</Text>
      {kofiUrl ? (
        <>
          <LoadingButton accessibilityHint={LINK_MESSAGES.opensBrowser} onPress={() => openLink(kofiUrl)}>
            {SUPPORT_MESSAGES.donateLabel}
          </LoadingButton>
          <Text style={noteStyle}>{SUPPORT_MESSAGES.donateNote}</Text>
        </>
      ) : (
        <>
          <LoadingButton disabled onPress={() => undefined}>
            {SUPPORT_MESSAGES.donateLabel}
          </LoadingButton>
          <Text style={noteStyle}>{SUPPORT_MESSAGES.donateComingSoon}</Text>
        </>
      )}
    </View>
  );
}

import { ADVISOR_COPY, ADVISOR_PATH, ADVISOR_TAGLINE } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { PRESSED_OPACITY } from "../../../constants/wowFade";
import { ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import WowLink from "../shared/WowLink";

/** The way into the Advisor from the character page, as on the website. */
export default function AdvisorLinkCard() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <WowLink href={ADVISOR_PATH}>
      {(open) => (
        <Pressable
          accessibilityLabel={`${ADVISOR_COPY.linkTitle} ${ADVISOR_TAGLINE}`}
          accessibilityRole="link"
          onPress={open}
          style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, gap: spacing.xs, padding: spacing.lg, borderWidth: 2, borderRadius: radius.md, borderColor: colors.primary, backgroundColor: colors.card, opacity: pressed ? PRESSED_OPACITY : 1 })}
          testID={ADVISOR_TEST_IDS.link}
        >
          <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{ADVISOR_COPY.linkTitle}</Text>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ADVISOR_TAGLINE}</Text>
        </Pressable>
      )}
    </WowLink>
  );
}

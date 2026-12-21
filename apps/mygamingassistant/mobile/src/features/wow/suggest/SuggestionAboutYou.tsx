import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { AboutYouState } from "@mygamingassistant/api-client/wow/types/featureRequests/aboutYouState";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { UNAVAILABLE_OPACITY } from "../../../constants/wowFade";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import TextLink from "../shared/TextLink";
import AboutYouFields from "./AboutYouFields";

interface SuggestionAboutYouProps {
  aboutYou: AboutYouState;
  disabled: boolean;
}

/**
 * "About you (optional)": folded by default, with a one-line summary of what will be sent and a visible note that it IS sent,
 * so nothing leaves the phone unannounced.
 */
export default function SuggestionAboutYou({ aboutYou, disabled }: SuggestionAboutYouProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const { summary, clear } = aboutYou;
  const hasAnswers = summary !== "";
  const line = hasAnswers ? `${summary} · ${SUGGEST_UI.aboutYouChange}` : SUGGEST_UI.aboutYouEmpty;
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={SUGGEST_TEST_IDS.aboutYou}>
      <Pressable
        accessibilityLabel={`${SUGGEST_UI.aboutYouTitle}. ${line}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen, disabled }}
        disabled={disabled}
        onPress={() => setIsOpen((open) => !open)}
        style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, opacity: disabled ? UNAVAILABLE_OPACITY : 1 }}
        testID={SUGGEST_TEST_IDS.aboutYouToggle}
      >
        <Text style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>{SUGGEST_UI.aboutYouTitle}</Text>
        <Text numberOfLines={1} style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>
          {line}
        </Text>
      </Pressable>
      {hasAnswers ? <Text style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.sm, fontSize: fontSize.xs, color: colors.mutedForeground }}>{SUGGEST_UI.aboutYouSent}</Text> : null}
      {isOpen ? (
        <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
          <AboutYouFields aboutYou={aboutYou} disabled={disabled} />
          {hasAnswers ? <TextLink isAction isMuted isSmall label={SUGGEST_UI.aboutYouClear} onPress={clear} /> : null}
        </View>
      ) : null}
    </View>
  );
}

import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import type { ConnectionsStepsProps } from "../../types/ConnectionsStepsProps";

/** How to get LinkedIn's export, folded as on the website: open at first when nothing is imported yet. */
export default function ConnectionsSteps({ startsOpen }: ConnectionsStepsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <View>
      <Pressable
        accessibilityHint={PHONE.stepsToggleHint}
        accessibilityLabel={MESSAGES.stepsHeading}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((open) => !open)}
        style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm }}
      >
        <Text importantForAccessibility="no" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {isOpen ? "▾" : "▸"}
        </Text>
        <Text style={{ flexShrink: 1, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{MESSAGES.stepsHeading}</Text>
      </Pressable>
      {isOpen ? (
        <View style={{ gap: spacing.xs }}>
          {MESSAGES.steps.map((step, index) => (
            <Text key={step} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${index + 1}. ${step}`}</Text>
          ))}
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PHONE.stepsLarge}</Text>
          <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{MESSAGES.privacy}</Text>
        </View>
      ) : null}
    </View>
  );
}

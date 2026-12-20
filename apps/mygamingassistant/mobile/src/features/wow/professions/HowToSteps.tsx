import type { HowToStep } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { Banner, useTheme } from "@platform/mobile";
import { Platform, Text, View } from "react-native";
import { MONOSPACE_FONT } from "../../../constants/fonts";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";

/** Numbered steps, with the fix for each common snag right under the step it happens in. A chat command is shown to type; the app has nothing to copy it to. */
export default function HowToSteps({ steps }: { steps: readonly HowToStep[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.lg }} testID={PROFESSIONS_TEST_IDS.steps}>
      {steps.map((step, index) => (
        <View key={step.id} style={{ flexDirection: "row", gap: spacing.md }}>
          <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primaryForeground }}>{index + 1}</Text>
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{step.title}</Text>
            <Text style={body}>{step.detail}</Text>
            {step.stuck ? (
              <Text style={{ ...body, color: colors.mutedForeground }}>
                <Text style={{ fontWeight: "600" }}>{PROFESSIONS_MESSAGES.stuck}</Text>
                {step.stuck}
              </Text>
            ) : null}
            {step.command ? (
              <Text selectable style={{ ...body, alignSelf: "flex-start", padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.muted, fontFamily: Platform.select(MONOSPACE_FONT) }}>
                {step.command}
              </Text>
            ) : null}
            {step.warning ? <Banner message={step.warning} tone="warning" /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

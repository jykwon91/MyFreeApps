import { MAX_DEPENDENTS, MIN_DEPENDENTS, ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { dependentsLabel } from "@mybookkeeper/api-client/utils/dependentsLabel";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DEPENDENTS_ACTIONS, ONBOARDING_DEPENDENTS_FONT_SIZE, ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import type { DependentsStepProps } from "../../types/DependentsStepProps";
import DependentsStepButton from "./DependentsStepButton";

/**
 * How many dependents, by − and + for a tap, and as one adjustable count for a screen reader, which swipes it
 * up or down and hears the new value.
 */
export default function DependentsStep({ value, onChange, disabled }: DependentsStepProps) {
  const { colors, spacing, fontSize } = useTheme();

  function adjust(action: string): void {
    if (disabled) return;
    if (action === "increment" && value < MAX_DEPENDENTS) onChange(value + 1);
    if (action === "decrement" && value > MIN_DEPENDENTS) onChange(value - 1);
  }

  return (
    <View style={{ gap: spacing.xl }}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{ONBOARDING_MESSAGES.dependentsIntro}</Text>
      <View style={{ alignItems: "center", gap: spacing.lg }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{ONBOARDING_MESSAGES.dependentsQuestion}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xl }}>
          <DependentsStepButton
            disabled={disabled || value <= MIN_DEPENDENTS}
            label={ONBOARDING_MESSAGES.decrease}
            onPress={() => onChange(value - 1)}
            symbol="−"
            valueText={dependentsLabel(value)}
            testID={ONBOARDING_TEST_IDS.decrease}
          />
          <Text
            accessibilityActions={DEPENDENTS_ACTIONS}
            accessibilityLabel={ONBOARDING_MESSAGES.dependentsQuestion}
            accessibilityRole="adjustable"
            accessibilityState={{ disabled }}
            accessibilityValue={{ text: dependentsLabel(value) }}
            accessible
            onAccessibilityAction={({ nativeEvent }) => adjust(nativeEvent.actionName)}
            style={{ minWidth: spacing.xxl, textAlign: "center", color: colors.foreground, fontSize: ONBOARDING_DEPENDENTS_FONT_SIZE, fontWeight: "600", fontVariant: ["tabular-nums"] }}
            testID={ONBOARDING_TEST_IDS.dependentsCount}
          >
            {value}
          </Text>
          <DependentsStepButton
            disabled={disabled || value >= MAX_DEPENDENTS}
            label={ONBOARDING_MESSAGES.increase}
            onPress={() => onChange(value + 1)}
            symbol="+"
            valueText={dependentsLabel(value)}
            testID={ONBOARDING_TEST_IDS.increase}
          />
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{dependentsLabel(value)}</Text>
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs, textAlign: "center" }}>{ONBOARDING_MESSAGES.dependentsFootnote}</Text>
    </View>
  );
}

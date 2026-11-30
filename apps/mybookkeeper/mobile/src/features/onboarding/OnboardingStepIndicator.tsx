import { ONBOARDING_MESSAGES, ONBOARDING_STEP_LABELS, ONBOARDING_TOTAL_STEPS } from "@mybookkeeper/api-client/constants/onboarding";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ONBOARDING_STEP_BAR_HEIGHT, ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import type { OnboardingStepIndicatorProps } from "../../types/OnboardingStepIndicatorProps";

/** A bar per step, filled up to this one, and which step this is by number and name. */
export default function OnboardingStepIndicator({ step }: OnboardingStepIndicatorProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: "row", gap: spacing.xs }}>
        {ONBOARDING_STEP_LABELS.map((label, index) => (
          <View
            key={label}
            style={{ flex: 1, height: ONBOARDING_STEP_BAR_HEIGHT, borderRadius: radius.full, backgroundColor: index <= step ? colors.primary : colors.border }}
          />
        ))}
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }} testID={ONBOARDING_TEST_IDS.stepCounter}>
        {`${ONBOARDING_MESSAGES.stepCounter(step + 1, ONBOARDING_TOTAL_STEPS)} · ${ONBOARDING_STEP_LABELS[step]}`}
      </Text>
    </View>
  );
}

import { ONBOARDING_FILING_STATUS_OPTIONS, ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import type { FilingStatusStepProps } from "../../types/FilingStatusStepProps";
import OnboardingOptionTile from "./OnboardingOptionTile";

export default function FilingStatusStep({ value, onChange, disabled }: FilingStatusStepProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{ONBOARDING_MESSAGES.filingIntro}</Text>
      <View accessibilityLabel={ONBOARDING_MESSAGES.filingGroup} accessibilityRole="radiogroup" style={{ gap: spacing.md }}>
        {ONBOARDING_FILING_STATUS_OPTIONS.map((option) => (
          <OnboardingOptionTile
            disabled={disabled}
            isSelected={option.value === value}
            key={option.value}
            kind="radio"
            onPress={() => onChange(option.value)}
            option={option}
            testID={ONBOARDING_TEST_IDS.filingStatus(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

import { ONBOARDING_MESSAGES, TAX_SITUATION_OPTIONS } from "@mybookkeeper/api-client/constants/onboarding";
import { toggleTaxSituation } from "@mybookkeeper/api-client/utils/toggleTaxSituation";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import type { TaxSituationStepProps } from "../../types/TaxSituationStepProps";
import OnboardingOptionTile from "./OnboardingOptionTile";

export default function TaxSituationStep({ value, onChange, disabled }: TaxSituationStepProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{ONBOARDING_MESSAGES.situationIntro}</Text>
      <View accessibilityLabel={ONBOARDING_MESSAGES.situationGroup} style={{ gap: spacing.md }} testID={ONBOARDING_TEST_IDS.situationGroup}>
        {TAX_SITUATION_OPTIONS.map((option) => (
          <OnboardingOptionTile
            disabled={disabled}
            isSelected={value.includes(option.value)}
            key={option.value}
            kind="checkbox"
            onPress={() => onChange(toggleTaxSituation(value, option.value))}
            option={option}
            testID={ONBOARDING_TEST_IDS.situation(option.value)}
          />
        ))}
      </View>
      {value.length === 0 ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{ONBOARDING_MESSAGES.situationHint}</Text>
      ) : null}
    </View>
  );
}

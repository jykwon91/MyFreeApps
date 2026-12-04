import {
  INITIAL_ONBOARDING_DATA,
  ONBOARDING_MESSAGES,
  ONBOARDING_TOTAL_STEPS,
} from "@mybookkeeper/api-client/constants/onboarding";
import { useCompleteOnboardingMutation } from "@mybookkeeper/api-client/store/taxProfileApi";
import type { OnboardingData } from "@mybookkeeper/api-client/types/tax-profile/OnboardingData";
import { onboardingCanProceed } from "@mybookkeeper/api-client/utils/onboardingCanProceed";
import { onboardingRequest } from "@mybookkeeper/api-client/utils/onboardingRequest";
import { onboardingStepTitle } from "@mybookkeeper/api-client/utils/onboardingStepTitle";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { isNoResponse } from "@platform/core/utils/isNoResponse";
import { type KeyboardAwareScrollRef, LoadingButton, PinnedBar, ScrollWithPinnedBar, useMotion, useTheme, useToast } from "@platform/mobile";
import { useCallback, useRef, useState } from "react";
import { AccessibilityInfo, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ONBOARDING_TEST_IDS } from "../../constants/onboarding";
import DependentsStep from "./DependentsStep";
import FilingStatusStep from "./FilingStatusStep";
import OnboardingStepIndicator from "./OnboardingStepIndicator";
import OnboardingWayOut from "./OnboardingWayOut";
import OnboardingWorkspaceName from "./OnboardingWorkspaceName";
import TaxSituationStep from "./TaxSituationStep";
import { useStepBackHandler } from "./useStepBackHandler";

/**
 * The website's first-time tax questions, one step at a time: what applies, filing status, dependents. Shown by
 * OnboardingGate in place of the app, so it carries its own way out; saving lets the gate open the app.
 */
export default function OnboardingScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const { top } = useSafeAreaInsets();
  const { isAnimated } = useMotion();
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [data, setData] = useState<OnboardingData>(INITIAL_ONBOARDING_DATA);
  const [completeOnboarding, { isLoading }] = useCompleteOnboardingMutation();
  const scroller = useRef<KeyboardAwareScrollRef>(null);
  const isLastStep = step === ONBOARDING_TOTAL_STEPS - 1;

  const goToStep = useCallback(
    (next: number) => {
      setStep(next);
      scroller.current?.scrollTo({ y: 0, animated: isAnimated });
      // Focus stays on the button pressed, so a screen reader wouldn't otherwise hear that the step changed.
      AccessibilityInfo.announceForAccessibility(onboardingStepTitle(next));
    },
    [isAnimated],
  );
  const goBack = useCallback(() => goToStep(step - 1), [goToStep, step]);
  useStepBackHandler(step > 0 && !isLoading, goBack);

  async function next(): Promise<void> {
    if (!isLastStep) {
      goToStep(step + 1);
      return;
    }
    const request = onboardingRequest(data);
    if (!request) return;
    try {
      await completeOnboarding(request).unwrap();
      showToast(ONBOARDING_MESSAGES.success);
    } catch (error) {
      if (isCancelledRequest(error)) return;
      showToast(isNoResponse(error) ? ONBOARDING_MESSAGES.offline : ONBOARDING_MESSAGES.failure, "error");
    }
  }

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: colors.background }} testID={ONBOARDING_TEST_IDS.screen}>
      <ScrollWithPinnedBar
        bar={
          <PinnedBar
            bottomSpacing={spacing.md}
            style={{
              flexDirection: "row",
              gap: spacing.md,
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.md,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            }}
          >
            {step > 0 ? (
              <LoadingButton disabled={isLoading} onPress={goBack} style={{ flex: 1 }} testID={ONBOARDING_TEST_IDS.back} variant="secondary">
                {ONBOARDING_MESSAGES.back}
              </LoadingButton>
            ) : null}
            <LoadingButton
              disabled={!onboardingCanProceed(step, data)}
              isLoading={isLoading}
              loadingText={isLastStep ? ONBOARDING_MESSAGES.finishing : undefined}
              onPress={next}
              style={{ flex: 1 }}
              testID={ONBOARDING_TEST_IDS.next}
            >
              {isLastStep ? ONBOARDING_MESSAGES.finish : ONBOARDING_MESSAGES.next}
            </LoadingButton>
          </PinnedBar>
        }
        contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }}
        ref={scroller}
      >
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }}>
            {ONBOARDING_MESSAGES.title}
          </Text>
          <OnboardingWorkspaceName />
          <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{ONBOARDING_MESSAGES.intro}</Text>
        </View>
        <OnboardingStepIndicator step={step} />
        {step === 0 ? (
          <TaxSituationStep disabled={isLoading} onChange={(tax_situations) => setData((prev) => ({ ...prev, tax_situations }))} value={data.tax_situations} />
        ) : null}
        {step === 1 ? (
          <FilingStatusStep disabled={isLoading} onChange={(filing_status) => setData((prev) => ({ ...prev, filing_status }))} value={data.filing_status} />
        ) : null}
        {step === 2 ? (
          <DependentsStep disabled={isLoading} onChange={(dependents_count) => setData((prev) => ({ ...prev, dependents_count }))} value={data.dependents_count} />
        ) : null}
        <OnboardingWayOut disabled={isLoading} />
      </ScrollWithPinnedBar>
    </View>
  );
}

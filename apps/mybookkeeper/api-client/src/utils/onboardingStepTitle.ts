import { ONBOARDING_MESSAGES, ONBOARDING_STEP_LABELS, ONBOARDING_TOTAL_STEPS } from "../constants/onboarding";

/** Which step this is by number and name, e.g. "Step 2 of 3 · Filing status", for `step` counted from 0. */
export function onboardingStepTitle(step: number): string {
  return `${ONBOARDING_MESSAGES.stepCounter(step + 1, ONBOARDING_TOTAL_STEPS)} · ${ONBOARDING_STEP_LABELS[step]}`;
}

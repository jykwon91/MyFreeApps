import type { OnboardingData } from "../types/tax-profile/OnboardingData";

/** Step 0 needs at least one tax situation, step 1 a filing status; the dependents step always has a count. */
export function onboardingCanProceed(step: number, data: OnboardingData): boolean {
  if (step === 0) return data.tax_situations.length > 0;
  if (step === 1) return data.filing_status !== null && data.filing_status !== "";
  return true;
}

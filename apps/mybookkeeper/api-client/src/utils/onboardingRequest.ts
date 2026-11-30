import type { CompleteOnboardingArgs } from "../types/tax-profile/CompleteOnboardingArgs";
import type { OnboardingData } from "../types/tax-profile/OnboardingData";

/** What to send to finish the questions, or null while no filing status is picked. */
export function onboardingRequest(data: OnboardingData): CompleteOnboardingArgs | null {
  if (!data.filing_status) return null;
  return {
    tax_situations: data.tax_situations,
    filing_status: data.filing_status,
    dependents_count: data.dependents_count,
  };
}

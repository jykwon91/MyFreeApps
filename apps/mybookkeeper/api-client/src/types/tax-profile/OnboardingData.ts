/** The first-time tax questions' answers so far; no filing status until one is picked. */
export interface OnboardingData {
  tax_situations: string[];
  filing_status: string | null;
  dependents_count: number;
}

import type { OrgRole } from "../types/organization/OrgRole";
import type { OnboardingData } from "../types/tax-profile/OnboardingData";
import type { TaxOption } from "../types/tax-profile/TaxOption";
import { FILING_STATUSES } from "./taxFilingStatuses";

export const ONBOARDING_STEP_LABELS = ["Your situation", "Filing status", "Dependents"] as const;

export const ONBOARDING_TOTAL_STEPS = ONBOARDING_STEP_LABELS.length;

export const INITIAL_ONBOARDING_DATA: OnboardingData = {
  tax_situations: [],
  filing_status: null,
  dependents_count: 0,
};

/** The server's limits on `dependents_count`. */
export const MIN_DEPENDENTS = 0;
export const MAX_DEPENDENTS = 20;

/** Only these may finish the questions (the server refuses anyone else), so only they are sent to them. */
export const ONBOARDING_ROLES: readonly OrgRole[] = ["owner", "admin"];

export const TAX_SITUATION_OPTIONS: TaxOption[] = [
  {
    value: "rental_property",
    label: "Rental Properties",
    description: "I own rental properties (Airbnb, long-term tenants)",
  },
  {
    value: "self_employment",
    label: "Self-Employment",
    description: "I'm self-employed, freelance, or do contract work",
  },
  {
    value: "w2_employment",
    label: "W-2 Employment",
    description: "I receive a W-2 from an employer",
  },
  {
    value: "investment",
    label: "Investments",
    description: "I have stocks, crypto, or other investments",
  },
];

const FILING_STATUS_DESCRIPTIONS: Record<(typeof FILING_STATUSES)[number]["value"], string> = {
  single: "Unmarried or legally separated",
  married_filing_jointly: "Married and filing a combined return",
  married_filing_separately: "Married but filing your own return",
  head_of_household: "Unmarried with a qualifying dependent",
  qualifying_surviving_spouse: "Widowed with a dependent child",
};

export const ONBOARDING_FILING_STATUS_OPTIONS: TaxOption[] = FILING_STATUSES.map(({ value, label }) => ({
  value,
  label,
  description: FILING_STATUS_DESCRIPTIONS[value],
}));

export const ONBOARDING_MESSAGES = {
  title: "MyBookkeeper",
  intro: "Let me ask you a few quick questions so I can set things up correctly for you.",
  stepCounter: (step: number, total: number) => `Step ${step} of ${total}`,
  situationIntro: "Select everything that applies to you — I'll use this to figure out which tax forms are relevant.",
  situationGroup: "Tax situation",
  situationHint: "Select at least one to continue.",
  filingIntro: "Your filing status affects your tax brackets and deductions. Pick the one that matches your situation.",
  filingGroup: "Filing status",
  dependentsIntro:
    "Dependents can affect your standard deduction, child tax credits, and other benefits. If you're not sure, 0 is fine for now — you can update this later.",
  dependentsQuestion: "How many dependents do you have?",
  dependentsFootnote: "A dependent is typically a child or qualifying relative you support financially.",
  decrease: "Decrease",
  increase: "Increase",
  back: "Back",
  next: "Next",
  finish: "Finish setup",
  finishing: "Setting up...",
  success: "You're all set! Let's get started.",
  failure: "Something went wrong. Want to try again?",
  offline: "You're offline. I kept your answers — tap Finish setup again when you're back online.",
  forWorkspace: (name: string) => `For ${name}`,
  checking: "Getting your workspace ready",
} as const;

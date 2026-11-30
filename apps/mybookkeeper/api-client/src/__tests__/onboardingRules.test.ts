import { describe, expect, it } from "vitest";
import { INITIAL_ONBOARDING_DATA, ONBOARDING_FILING_STATUS_OPTIONS } from "../constants/onboarding";
import { FILING_STATUSES } from "../constants/taxFilingStatuses";
import type { OrgRole } from "../types/organization/OrgRole";
import type { TaxProfile } from "../types/tax-profile/TaxProfile";
import { awaitingOnboardingCheck } from "../utils/awaitingOnboardingCheck";
import { canCompleteOnboarding } from "../utils/canCompleteOnboarding";
import { dependentsLabel } from "../utils/dependentsLabel";
import { needsOnboarding } from "../utils/needsOnboarding";
import { onboardingCanProceed } from "../utils/onboardingCanProceed";
import { onboardingRequest } from "../utils/onboardingRequest";
import { onboardingStepTitle } from "../utils/onboardingStepTitle";
import { toggleTaxSituation } from "../utils/toggleTaxSituation";

function profile(onboarding_completed: boolean): TaxProfile {
  return { id: "p1", organization_id: "w1", tax_situations: [], dependents_count: 0, onboarding_completed };
}

describe("who is sent to the first-time tax questions", () => {
  it.each<[OrgRole, boolean]>([
    ["owner", true],
    ["admin", true],
    ["user", false],
    ["viewer", false],
  ])("a %s of an unanswered workspace: %s", (role, expected) => {
    expect(needsOnboarding(profile(false), role)).toBe(expected);
    expect(canCompleteOnboarding(role)).toBe(expected);
  });

  it("nobody once the questions are answered", () => {
    expect(needsOnboarding(profile(true), "owner")).toBe(false);
  });

  it("nobody while the profile or the role is still unknown", () => {
    expect(needsOnboarding(undefined, "owner")).toBe(false);
    expect(needsOnboarding(profile(false), null)).toBe(false);
    expect(canCompleteOnboarding(null)).toBe(false);
  });
});

describe("onboardingCanProceed", () => {
  it("needs a tax situation on the first step", () => {
    expect(onboardingCanProceed(0, INITIAL_ONBOARDING_DATA)).toBe(false);
    expect(onboardingCanProceed(0, { ...INITIAL_ONBOARDING_DATA, tax_situations: ["investment"] })).toBe(true);
  });

  it("needs a filing status on the second step", () => {
    expect(onboardingCanProceed(1, INITIAL_ONBOARDING_DATA)).toBe(false);
    expect(onboardingCanProceed(1, { ...INITIAL_ONBOARDING_DATA, filing_status: "" })).toBe(false);
    expect(onboardingCanProceed(1, { ...INITIAL_ONBOARDING_DATA, filing_status: "single" })).toBe(true);
  });

  it("always lets the dependents step finish", () => {
    expect(onboardingCanProceed(2, INITIAL_ONBOARDING_DATA)).toBe(true);
  });
});

describe("onboardingRequest", () => {
  it("sends every answer once a filing status is picked", () => {
    expect(onboardingRequest({ tax_situations: ["rental_property"], filing_status: "head_of_household", dependents_count: 2 })).toEqual({
      tax_situations: ["rental_property"],
      filing_status: "head_of_household",
      dependents_count: 2,
    });
  });

  it("sends nothing without a filing status", () => {
    expect(onboardingRequest(INITIAL_ONBOARDING_DATA)).toBeNull();
  });
});

describe("toggleTaxSituation", () => {
  it("adds a situation not yet picked and removes one that is", () => {
    expect(toggleTaxSituation(["investment"], "w2_employment")).toEqual(["investment", "w2_employment"]);
    expect(toggleTaxSituation(["investment", "w2_employment"], "investment")).toEqual(["w2_employment"]);
  });
});

describe("dependentsLabel", () => {
  it.each([
    [0, "No dependents"],
    [1, "1 dependent"],
    [3, "3 dependents"],
  ])("%i reads %s", (count, label) => {
    expect(dependentsLabel(count)).toBe(label);
  });
});

describe("ONBOARDING_FILING_STATUS_OPTIONS", () => {
  it("offers every filing status, labelled as elsewhere, each with a description", () => {
    expect(ONBOARDING_FILING_STATUS_OPTIONS.map(({ value, label }) => ({ value, label }))).toEqual(
      FILING_STATUSES.map(({ value, label }) => ({ value, label })),
    );
    expect(ONBOARDING_FILING_STATUS_OPTIONS.every((option) => option.description.length > 0)).toBe(true);
  });
});

describe("awaitingOnboardingCheck", () => {
  const unfinished: TaxProfile = { id: "p1", organization_id: "w1", tax_situations: [], dependents_count: 0, onboarding_completed: false };

  it.each(["owner", "admin"] as const)("waits for an %s's profile while it loads", (role) => {
    expect(awaitingOnboardingCheck(undefined, role, false)).toBe(true);
  });

  it.each(["user", "viewer", null] as const)("never waits for %s, who isn't sent to the questions", (role) => {
    expect(awaitingOnboardingCheck(undefined, role, false)).toBe(false);
  });

  it("stops waiting once the profile is in", () => {
    expect(awaitingOnboardingCheck(unfinished, "owner", false)).toBe(false);
  });

  it("stops waiting when the profile can't be read, letting the app in", () => {
    expect(awaitingOnboardingCheck(undefined, "owner", true)).toBe(false);
  });
});

describe("onboardingStepTitle", () => {
  it("names the step by number and name", () => {
    expect(onboardingStepTitle(0)).toBe("Step 1 of 3 · Your situation");
    expect(onboardingStepTitle(1)).toBe("Step 2 of 3 · Filing status");
    expect(onboardingStepTitle(2)).toBe("Step 3 of 3 · Dependents");
  });
});

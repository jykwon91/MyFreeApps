/**
 * Unit tests for the insurance-policy form ↔ API conversion.
 *
 * The blank-field cases matter most: `Number("")` is 0, so a naive conversion
 * posts a real zero premium ("free") or zero deductible ("first-dollar
 * coverage") for a field the operator never filled in.
 */
import { describe, it, expect } from "vitest";
import {
  EMPTY_POLICY_FORM,
  policyToFormValues,
  toPolicyPayload,
} from "../utils/insurancePolicyForm";
import { insurancePolicyFormProblems } from "../utils/insurancePolicyFormProblems";
import type { InsurancePolicyDetail } from "../types/insurance/insurance-policy-detail";

const POLICY: InsurancePolicyDetail = {
  id: "policy-abc",
  user_id: "user-1",
  organization_id: "org-1",
  property_id: "property-1",
  property_name: "102 Example St",
  source_document_id: null,
  policy_name: "Landlord Insurance",
  carrier: "State Farm",
  policy_number: "POL-12345",
  effective_date: "2025-01-01",
  expiration_date: "2026-01-01",
  coverage_amount_cents: 50000000,
  premium_cents: 11200,
  premium_frequency: "monthly",
  fees_and_taxes_cents: 30000,
  deductible_cents: 250000,
  wind_hail_deductible_pct: "2.00",
  annual_premium_cents: 134400,
  annual_total_cents: 164400,
  notes: "Annual renewal reminder set.",
  attachments: [],
  created_at: "2025-01-01T00:00:00Z",
  updated_at: "2025-01-01T00:00:00Z",
};

describe("toPolicyPayload", () => {
  it("posts nulls for every optional field left blank", () => {
    const payload = toPolicyPayload({ ...EMPTY_POLICY_FORM, policyName: "Policy" }, ".");
    expect(payload).toEqual({
      policy_name: "Policy",
      carrier: null,
      policy_number: null,
      effective_date: null,
      expiration_date: null,
      coverage_amount_cents: null,
      premium_cents: null,
      premium_frequency: null,
      fees_and_taxes_cents: null,
      deductible_cents: null,
      wind_hail_deductible_pct: null,
      notes: null,
    });
  });

  it("posts a complete premium pair", () => {
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      premiumDollars: "112",
      premiumFrequency: "monthly",
    }, ".");
    expect(payload.premium_cents).toBe(11200);
    expect(payload.premium_frequency).toBe("monthly");
  });

  it("drops a frequency chosen without an amount", () => {
    // The backend rejects a half-set pair; a user who picked a period but never
    // typed a number did not record a premium.
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      premiumFrequency: "annual",
    }, ".");
    expect(payload.premium_cents).toBeNull();
    expect(payload.premium_frequency).toBeNull();
  });

  it("drops an amount typed without a frequency", () => {
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      premiumDollars: "1240",
    }, ".");
    expect(payload.premium_cents).toBeNull();
    expect(payload.premium_frequency).toBeNull();
  });

  it("drops a zero premium — the backend requires a positive amount", () => {
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      premiumDollars: "0",
      premiumFrequency: "annual",
    }, ".");
    expect(payload.premium_cents).toBeNull();
    expect(payload.premium_frequency).toBeNull();
  });

  it("posts fees and taxes apart from the premium", () => {
    // A renewal with sizeable fees and taxes. Typed as one $2,985.17 figure these
    // become a premium 15% over what the coverage is actually priced at, and
    // the overpaying comparison has no way to tell.
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Lloyd's Certificate TDP 3",
      premiumDollars: "2591",
      premiumFrequency: "annual",
      feesAndTaxesDollars: "394.17",
    }, ".");

    expect(payload.premium_cents).toBe(259100);
    expect(payload.fees_and_taxes_cents).toBe(39417);
    expect(payload.premium_cents! + payload.fees_and_taxes_cents!).toBe(298517);
  });

  it("keeps zero fees, which is what an admitted carrier charges", () => {
    // Distinct from a blank field: one says "none", the other "not recorded".
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      feesAndTaxesDollars: "0",
    }, ".");

    expect(payload.fees_and_taxes_cents).toBe(0);
  });

  it("keeps a zero deductible, which is a real policy term", () => {
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      deductibleDollars: "0",
    }, ".");
    expect(payload.deductible_cents).toBe(0);
  });

  it("trims surrounding whitespace from text fields", () => {
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "  Policy  ",
      carrier: "  State Farm  ",
    }, ".");
    expect(payload.policy_name).toBe("Policy");
    expect(payload.carrier).toBe("State Farm");
  });

  it("posts the wind/hail percentage as a string, matching the Numeric column", () => {
    const payload = toPolicyPayload({
      ...EMPTY_POLICY_FORM,
      policyName: "Policy",
      windHailPct: "2",
    }, ".");
    expect(payload.wind_hail_deductible_pct).toBe("2");
  });
});

describe("toPolicyPayload wind/hail percentage on a comma keypad", () => {
  const send = (windHailPct: string) =>
    toPolicyPayload({ ...EMPTY_POLICY_FORM, policyName: "Policy", windHailPct }, ",").wind_hail_deductible_pct;

  it("sends the percentage the form checked, with a \".\" decimal point", () => {
    expect(send("2,5")).toBe("2.5");
    expect(send(" 2,50 ")).toBe("2.50");
    expect(send("2,500")).toBe("2.50");
  });

  it("still sends a prefilled \".\" percentage unchanged", () => {
    expect(send("2.00")).toBe("2.00");
  });

  it("sends nothing for blank or unreadable text rather than a guess", () => {
    expect(send("")).toBeNull();
    expect(send("2,5,0")).toBeNull();
  });
});

describe("toPolicyPayload on a comma keypad", () => {
  it("sends exactly the cents that were checked, however the amounts were typed", () => {
    const payload = toPolicyPayload(
      {
        ...EMPTY_POLICY_FORM,
        policyName: "Policy",
        premiumDollars: "1250,50",
        premiumFrequency: "annual",
        coverageDollars: "$250.000,25",
        feesAndTaxesDollars: "1.234",
        deductibleDollars: "2 500",
      },
      ",",
    );
    expect(payload).toMatchObject({ premium_cents: 125050, coverage_amount_cents: 25000025, fees_and_taxes_cents: 123400, deductible_cents: 250000 });
  });

  it("sends the same cents for the same dollars on a dot keypad", () => {
    const payload = toPolicyPayload({ ...EMPTY_POLICY_FORM, policyName: "Policy", premiumDollars: "1,250.50", premiumFrequency: "annual" }, ".");
    expect(payload.premium_cents).toBe(125050);
  });

  it("round-trips the form's own dollars text on a comma keypad", () => {
    expect(toPolicyPayload(policyToFormValues({ ...POLICY, premium_cents: 125055 }, ","), ",").premium_cents).toBe(125055);
  });
});

describe("policyToFormValues", () => {
  it("seeds every field from the stored policy", () => {
    expect(policyToFormValues(POLICY, ".")).toEqual({
      policyName: "Landlord Insurance",
      carrier: "State Farm",
      policyNumber: "POL-12345",
      effectiveDate: "2025-01-01",
      expirationDate: "2026-01-01",
      coverageDollars: "500000",
      premiumDollars: "112",
      premiumFrequency: "monthly",
      feesAndTaxesDollars: "300",
      deductibleDollars: "2500",
      windHailPct: "2.00",
      notes: "Annual renewal reminder set.",
    });
  });

  it("maps unrecorded fields to blank inputs, not to zeros", () => {
    const values = policyToFormValues({
      ...POLICY,
      carrier: null,
      policy_number: null,
      effective_date: null,
      expiration_date: null,
      coverage_amount_cents: null,
      premium_cents: null,
      premium_frequency: null,
      fees_and_taxes_cents: null,
      deductible_cents: null,
      wind_hail_deductible_pct: null,
      notes: null,
    }, ".");
    expect(values).toEqual({
      ...EMPTY_POLICY_FORM,
      policyName: "Landlord Insurance",
    });
  });

  it("round-trips a policy through the form back to the same payload", () => {
    const payload = toPolicyPayload(policyToFormValues(POLICY, "."), ".");
    expect(payload.premium_cents).toBe(POLICY.premium_cents);
    expect(payload.premium_frequency).toBe(POLICY.premium_frequency);
    expect(payload.deductible_cents).toBe(POLICY.deductible_cents);
    expect(payload.coverage_amount_cents).toBe(POLICY.coverage_amount_cents);
    expect(payload.wind_hail_deductible_pct).toBe(POLICY.wind_hail_deductible_pct);
  });
});

describe.each([[".", "1250.5"], [",", "1250,5"]] as const)("policyToFormValues on a %s keypad", (separator, shown) => {
  const policyWith = (cents: number | null) => ({ ...POLICY, premium_cents: cents, coverage_amount_cents: cents, fees_and_taxes_cents: cents, deductible_cents: cents });

  it("shows every amount with the keypad's own decimal separator", () => {
    const values = policyToFormValues(policyWith(125_050), separator);
    expect([values.coverageDollars, values.premiumDollars, values.feesAndTaxesDollars, values.deductibleDollars]).toEqual([shown, shown, shown, shown]);
  });

  it("never reads the prefilled premium plus two more typed digits as 250,505 dollars", () => {
    const prefilled = policyToFormValues(policyWith(25_050), separator);
    const typed = { ...prefilled, premiumDollars: `${prefilled.premiumDollars}05` };
    expect(toPolicyPayload(typed, separator).premium_cents).not.toBe(25_050_500);
    expect(insurancePolicyFormProblems(typed, separator).premiumDollars).toBeDefined();
  });

  it("saves unchanged amounts back to the same cents for 1, 99, 100, 125,050 and a large amount", () => {
    for (const cents of [1, 99, 100, 125_050, 99_999_999_999_99]) {
      const payload = toPolicyPayload(policyToFormValues(policyWith(cents), separator), separator);
      expect([payload.premium_cents, payload.coverage_amount_cents, payload.fees_and_taxes_cents, payload.deductible_cents]).toEqual([cents, cents, cents, cents]);
    }
  });

  it("saves zero as zero and no amount as none", () => {
    expect(toPolicyPayload(policyToFormValues(policyWith(0), separator), separator).deductible_cents).toBe(0);
    expect(toPolicyPayload(policyToFormValues(policyWith(null), separator), separator).deductible_cents).toBeNull();
  });

  it("shows zero and one cent as typed", () => {
    expect(policyToFormValues(policyWith(0), separator).deductibleDollars).toBe("0");
    expect(policyToFormValues(policyWith(1), separator).deductibleDollars).toBe(`0${separator}01`);
  });
});

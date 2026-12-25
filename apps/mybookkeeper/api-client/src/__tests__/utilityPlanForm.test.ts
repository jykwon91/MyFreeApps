/**
 * Unit tests for the utility-plan form conversions.
 *
 * These functions are the only place a plan crosses between the API's shape
 * (integer cents, Decimal-as-string rates) and the form's (everything a
 * string). A rounding slip here misprices every comparison built on the row,
 * so the round trip is asserted field by field.
 */
import { describe, it, expect } from "vitest";
import { UTILITY_PLAN_FORM_PROBLEMS } from "../constants/utilityPlanForm";
import {
  EMPTY_UTILITY_PLAN_FORM,
  toUtilityPlanFields,
  toUtilityPlanFormValues,
  utilityPlanFormProblems,
} from "../utils/utilityPlanForm";
import type { UtilityPlanDetail } from "../types/utility/utility-plan-detail";

function makeDetail(overrides: Partial<UtilityPlanDetail> = {}): UtilityPlanDetail {
  return {
    id: "plan-a",
    user_id: "user-1",
    organization_id: "org-1",
    property_id: "prop-1",
    property_name: "6734 Peerless St",
    service_type: "electricity",
    provider_name: "Constellation",
    account_number: "204430810",
    plan_name: "FIXED Electricity Plan",
    rate_type: "fixed",
    energy_charge_cents_per_kwh: "11.6000",
    tdu_charge_cents_per_kwh: "5.3509",
    avg_price_cents_per_kwh_at_1000: "13.9000",
    monthly_base_charge_cents: 439,
    term_months: 12,
    service_start_date: "2025-01-23",
    term_end_date: "2026-01-23",
    early_termination_fee_cents: 15000,
    has_bill_credit: false,
    bill_credit_amount_cents: null,
    bill_credit_threshold_kwh: null,
    min_usage_fee_cents: 0,
    min_usage_threshold_kwh: 999,
    post_promo_monthly_cents: null,
    equipment_fee_monthly_cents: null,
    download_mbps: null,
    upload_mbps: null,
    data_cap_gb: null,
    source_document_id: null,
    notes: "Account number unresolved — set it from a bill.",
    days_until_term_end: -196,
    renewal_status: "expired",
    is_current: true,
    created_at: "2025-01-23T00:00:00Z",
    updated_at: "2025-01-23T00:00:00Z",
    ...overrides,
  };
}

describe("toUtilityPlanFormValues on a decimal-comma phone", () => {
  it("opens every dollar amount with the keypad's comma and opens the per-kWh rates with the comma too", () => {
    const values = toUtilityPlanFormValues(
      makeDetail({ post_promo_monthly_cents: 8999, equipment_fee_monthly_cents: 1500, has_bill_credit: true, bill_credit_amount_cents: 3500, bill_credit_threshold_kwh: 1000 }),
      ",",
    );

    expect(values).toMatchObject({
      monthlyBase: "4,39",
      etf: "150,00",
      minUsageFee: "0,00",
      billCreditAmount: "35,00",
      postPromoMonthly: "89,99",
      equipmentFeeMonthly: "15,00",
      energyCharge: "11,6",
      tduCharge: "5,3509",
      avgPrice: "13,9",
    });
  });

  it("saves an untouched plan exactly as the dot keypad does, and reports no problems", () => {
    const plan = makeDetail({ post_promo_monthly_cents: 8999, term_end_date: "2027-02-17" });
    const comma = toUtilityPlanFormValues(plan, ",");

    expect(utilityPlanFormProblems(comma, ",")).toEqual({});
    expect(toUtilityPlanFields(comma, ",")).toEqual(toUtilityPlanFields(toUtilityPlanFormValues(plan, "."), "."));
  });

  it("refuses a third decimal typed after the opened amount instead of reading thousands", () => {
    const plan = makeDetail();
    const typed = { ...toUtilityPlanFormValues(plan, ","), monthlyBase: `${toUtilityPlanFormValues(plan, ",").monthlyBase}5` };

    expect(typed.monthlyBase).toBe("4,395");
    expect(utilityPlanFormProblems(typed, ",").monthlyBase).toBe(UTILITY_PLAN_FORM_PROBLEMS.notDollars(","));
  });

  it("is what the old dot text would have misread: 4.39 plus a typed 5 on a comma keypad is 4,395 dollars", () => {
    expect(toUtilityPlanFields({ ...toUtilityPlanFormValues(makeDetail(), "."), monthlyBase: "4.395" }, ",").monthly_base_charge_cents).toBe(439500);
  });
});

describe("toUtilityPlanFormValues", () => {
  it("prefills every editable field from a saved plan", () => {
    const values = toUtilityPlanFormValues(makeDetail(), ".");

    expect(values).toEqual({
      serviceType: "electricity",
      rateType: "fixed",
      providerName: "Constellation",
      planName: "FIXED Electricity Plan",
      accountNumber: "204430810",
      energyCharge: "11.6",
      tduCharge: "5.3509",
      avgPrice: "13.9",
      monthlyBase: "4.39",
      termMonths: "12",
      serviceStartDate: "2025-01-23",
      termEndDate: "2026-01-23",
      etf: "150.00",
      hasBillCredit: false,
      billCreditAmount: "",
      billCreditThreshold: "",
      minUsageFee: "0.00",
      minUsageThreshold: "999",
      postPromoMonthly: "",
      equipmentFeeMonthly: "",
      downloadMbps: "",
      uploadMbps: "",
      dataCapGb: "",
    });
  });

  it("prefills the internet terms of an internet plan", () => {
    const values = toUtilityPlanFormValues(
      makeDetail({
        service_type: "internet",
        post_promo_monthly_cents: 8999,
        equipment_fee_monthly_cents: 1500,
        download_mbps: 1000,
        upload_mbps: 1000,
        data_cap_gb: 1200,
      }), ".",
    );

    expect(values.postPromoMonthly).toBe("89.99");
    expect(values.equipmentFeeMonthly).toBe("15.00");
    expect(values.downloadMbps).toBe("1000");
    expect(values.uploadMbps).toBe("1000");
    expect(values.dataCapGb).toBe("1200");
  });

  it("keeps a stated zero minimum-usage fee rather than blanking it", () => {
    // "$0.00 minimum usage fee" is a recorded promise, not an absence. Blanking
    // it would send null back on the next save and erase what the EFL said.
    const values = toUtilityPlanFormValues(makeDetail({ min_usage_fee_cents: 0 }), ".");

    expect(values.minUsageFee).toBe("0.00");
  });

  it("keeps a sub-cent TDU rate intact rather than rounding to two places", () => {
    // 5.3509 rounded to 5.35 would misprice a year of delivery charges.
    const values = toUtilityPlanFormValues(makeDetail(), ".");
    expect(values.tduCharge).toBe("5.3509");
  });

  it("renders an absent optional field as blank, not as zero", () => {
    const values = toUtilityPlanFormValues(
      makeDetail({
        plan_name: null,
        account_number: null,
        energy_charge_cents_per_kwh: null,
        monthly_base_charge_cents: null,
        term_months: null,
        service_start_date: null,
        term_end_date: null,
        early_termination_fee_cents: null,
      }), ".",
    );

    expect(values.planName).toBe("");
    expect(values.accountNumber).toBe("");
    expect(values.energyCharge).toBe("");
    expect(values.monthlyBase).toBe("");
    expect(values.termMonths).toBe("");
    expect(values.serviceStartDate).toBe("");
    expect(values.termEndDate).toBe("");
    expect(values.etf).toBe("");
  });

  it("prefills bill-credit terms when the plan has one", () => {
    const values = toUtilityPlanFormValues(
      makeDetail({
        has_bill_credit: true,
        bill_credit_amount_cents: 3500,
        bill_credit_threshold_kwh: 1000,
      }), ".",
    );

    expect(values.hasBillCredit).toBe(true);
    expect(values.billCreditAmount).toBe("35.00");
    expect(values.billCreditThreshold).toBe("1000");
  });
});

describe("toUtilityPlanFields", () => {
  it("round-trips a saved plan back to the same values", () => {
    const plan = makeDetail();
    const payload = toUtilityPlanFields(toUtilityPlanFormValues(plan, "."), ".");

    expect(payload.provider_name).toBe(plan.provider_name);
    expect(payload.plan_name).toBe(plan.plan_name);
    expect(payload.account_number).toBe(plan.account_number);
    expect(payload.monthly_base_charge_cents).toBe(439);
    expect(payload.early_termination_fee_cents).toBe(15000);
    expect(payload.term_months).toBe(12);
    expect(payload.service_start_date).toBe("2025-01-23");
    expect(payload.term_end_date).toBe("2026-01-23");
  });

  it("sends rates as strings so precision survives the JSON boundary", () => {
    const payload = toUtilityPlanFields(toUtilityPlanFormValues(makeDetail(), "."), ".");

    expect(payload.tdu_charge_cents_per_kwh).toBe("5.3509");
    expect(typeof payload.tdu_charge_cents_per_kwh).toBe("string");
  });

  it("sends decimal-comma rates as the \".\" rates the form checked", () => {
    const values = { ...toUtilityPlanFormValues(makeDetail(), "."), energyCharge: "11,5", tduCharge: " 5,3509 ", avgPrice: "13.9" };
    const payload = toUtilityPlanFields(values, ",");

    expect(payload.energy_charge_cents_per_kwh).toBe("11.5");
    expect(payload.tdu_charge_cents_per_kwh).toBe("5.3509");
    expect(payload.avg_price_cents_per_kwh_at_1000).toBe("13.9");
  });

  /**
   * The API applies exactly the keys it receives (``exclude_unset``). Emitting
   * ``notes`` as null would erase the provenance line the seeded plans carry,
   * and this form still has no input for it.
   */
  it("omits the fields the form does not edit rather than nulling them", () => {
    const payload = toUtilityPlanFields(toUtilityPlanFormValues(makeDetail(), "."), ".");

    expect(payload).not.toHaveProperty("notes");
    expect(payload).not.toHaveProperty("property_id");
  });

  it("round-trips the minimum-usage terms it now edits", () => {
    // Previously omitted so a PATCH couldn't erase them. Now that the form
    // holds them, a save must carry them back unchanged.
    const payload = toUtilityPlanFields(toUtilityPlanFormValues(makeDetail(), "."), ".");

    expect(payload.min_usage_fee_cents).toBe(0);
    expect(payload.min_usage_threshold_kwh).toBe(999);
  });

  it("round-trips the internet terms it now edits", () => {
    const payload = toUtilityPlanFields(
      toUtilityPlanFormValues(
        makeDetail({
          service_type: "internet",
          post_promo_monthly_cents: 8999,
          equipment_fee_monthly_cents: 1500,
          download_mbps: 1000,
          upload_mbps: 35,
          data_cap_gb: 1200,
        }), ".",
      ), ".",
    );

    expect(payload.post_promo_monthly_cents).toBe(8999);
    expect(payload.equipment_fee_monthly_cents).toBe(1500);
    expect(payload.download_mbps).toBe(1000);
    expect(payload.upload_mbps).toBe(35);
    expect(payload.data_cap_gb).toBe(1200);
  });

  /**
   * The inputs are hidden for services they don't describe, but the values
   * behind them are still sent. Clearing them on a service-type change would
   * destroy an internet plan's speeds the moment someone corrected a typo in
   * its service — there is no CHECK constraint forcing the drop, unlike the
   * bill-credit pair.
   */
  it("keeps internet terms when the service type is not internet", () => {
    const payload = toUtilityPlanFields({
      ...EMPTY_UTILITY_PLAN_FORM,
      providerName: "Spectrum",
      serviceType: "electricity",
      downloadMbps: "1000",
      termEndDate: "2027-02-17",
      postPromoMonthly: "89.99",
    }, ".");

    expect(payload.download_mbps).toBe(1000);
    expect(payload.post_promo_monthly_cents).toBe(8999);
  });

  it("turns an untouched optional field into null, not an empty string", () => {
    const payload = toUtilityPlanFields(EMPTY_UTILITY_PLAN_FORM, ".");

    expect(payload.plan_name).toBeNull();
    expect(payload.account_number).toBeNull();
    expect(payload.energy_charge_cents_per_kwh).toBeNull();
    expect(payload.monthly_base_charge_cents).toBeNull();
    expect(payload.term_months).toBeNull();
    expect(payload.service_start_date).toBeNull();
    expect(payload.term_end_date).toBeNull();
  });

  it("converts dollars to integer cents", () => {
    const payload = toUtilityPlanFields({
      ...EMPTY_UTILITY_PLAN_FORM,
      providerName: "Reliant",
      monthlyBase: "4.39",
      etf: "150",
    }, ".");

    expect(payload.monthly_base_charge_cents).toBe(439);
    expect(payload.early_termination_fee_cents).toBe(15000);
  });

  it("drops bill-credit figures when the credit is switched off", () => {
    // Otherwise unchecking the box would leave a credit amount on the row and
    // the backend would reject the half-recorded pair.
    const payload = toUtilityPlanFields({
      ...EMPTY_UTILITY_PLAN_FORM,
      providerName: "Reliant",
      hasBillCredit: false,
      billCreditAmount: "35",
      billCreditThreshold: "1000",
    }, ".");

    expect(payload.has_bill_credit).toBe(false);
    expect(payload.bill_credit_amount_cents).toBeNull();
    expect(payload.bill_credit_threshold_kwh).toBeNull();
  });

  it("trims surrounding whitespace off text fields", () => {
    const payload = toUtilityPlanFields({
      ...EMPTY_UTILITY_PLAN_FORM,
      providerName: "  Constellation  ",
      planName: "  12 Month Fixed  ",
    }, ".");

    expect(payload.provider_name).toBe("Constellation");
    expect(payload.plan_name).toBe("12 Month Fixed");
  });
});

describe("utilityPlanFormProblems", () => {
  const valid = { ...EMPTY_UTILITY_PLAN_FORM, providerName: "Reliant" };

  it("finds nothing wrong with a named provider and nothing else", () => {
    expect(utilityPlanFormProblems(valid, ".")).toEqual({});
  });

  it("points at the provider field when it is blank", () => {
    expect(Object.keys(utilityPlanFormProblems({ ...valid, providerName: "   " }, "."))).toEqual(["providerName"]);
  });

  it("wants both halves of a bill credit", () => {
    const problems = utilityPlanFormProblems({ ...valid, hasBillCredit: true, billCreditAmount: "50", billCreditThreshold: "" }, ".");
    expect(Object.keys(problems)).toEqual(["billCreditThreshold"]);
  });

  it("ignores a blank credit when no credit is claimed", () => {
    expect(utilityPlanFormProblems({ ...valid, hasBillCredit: false, billCreditAmount: "" }, ".")).toEqual({});
  });

  it("rejects a price step that has no end date to announce it", () => {
    expect(Object.keys(utilityPlanFormProblems({ ...valid, postPromoMonthly: "99", termEndDate: "" }, "."))).toEqual(["termEndDate"]);
    expect(utilityPlanFormProblems({ ...valid, postPromoMonthly: "99", termEndDate: "2027-01-01" }, ".")).toEqual({});
  });

  it("rejects zero for a speed or cap but accepts blank", () => {
    expect(Object.keys(utilityPlanFormProblems({ ...valid, downloadMbps: "0", dataCapGb: "-1" }, ".")).sort()).toEqual(["dataCapGb", "downloadMbps"]);
    expect(utilityPlanFormProblems({ ...valid, downloadMbps: "" }, ".")).toEqual({});
  });

  it("flags an unreadable dollar amount on its own field, instead of letting it become null and wipe the stored figure", () => {
    const problems = utilityPlanFormProblems({ ...valid, etf: "1.50." }, ".");
    expect(problems).toEqual({ etf: UTILITY_PLAN_FORM_PROBLEMS.notDollars(".") });
    expect(toUtilityPlanFields({ ...valid, etf: "1.50." }, ".").early_termination_fee_cents).toBeNull();
  });

  it.each(["monthlyBase", "etf", "minUsageFee", "postPromoMonthly", "equipmentFeeMonthly"] as const)("flags a %s that is not a dollar amount", (field) => {
    const problems = utilityPlanFormProblems({ ...valid, termEndDate: "2027-01-01", [field]: "abc" }, ".");
    expect(problems[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.notDollars("."));
  });

  it.each(["energyCharge", "tduCharge", "avgPrice"] as const)("flags a %s that is not a rate, or has more than four decimals", (field) => {
    expect(utilityPlanFormProblems({ ...valid, [field]: "11.5." }, ".")[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.notRate("."));
    expect(utilityPlanFormProblems({ ...valid, [field]: "5.35091" }, ".")[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.notRate("."));
    expect(utilityPlanFormProblems({ ...valid, [field]: "5.3509" }, ".")[field]).toBeUndefined();
  });

  it.each(["energyCharge", "tduCharge", "avgPrice"] as const)("reads a %s typed with a decimal comma on a comma phone", (field) => {
    for (const good of ["11,5", "5,3509", "999,9999", "11.6"]) {
      expect(utilityPlanFormProblems({ ...valid, [field]: good }, ",")[field]).toBeUndefined();
    }
    expect(utilityPlanFormProblems({ ...valid, [field]: "5,35091" }, ",")[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.notRate(","));
    expect(utilityPlanFormProblems({ ...valid, [field]: "11,5,0" }, ",")[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.notRate(","));
    expect(utilityPlanFormProblems({ ...valid, [field]: "1000,5" }, ",")[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh(","));
    expect(utilityPlanFormProblems({ ...valid, [field]: "11,5" }, ".")[field]).toBe(UTILITY_PLAN_FORM_PROBLEMS.notRate("."));
  });

  it("shows the rate examples in the person's decimal mark", () => {
    expect(UTILITY_PLAN_FORM_PROBLEMS.notRate(",")).toContain("11,5");
    expect(UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh(",")).toContain("999,9999");
    expect(UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh(".")).toContain("999.9999");
  });

  it("flags a bill credit pair that cannot be read, only while the credit is claimed", () => {
    const unreadable = { ...valid, billCreditAmount: "5o", billCreditThreshold: "1,000" };
    expect(utilityPlanFormProblems({ ...unreadable, hasBillCredit: true }, ".")).toEqual({
      billCreditAmount: UTILITY_PLAN_FORM_PROBLEMS.notDollars("."),
      billCreditThreshold: UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber,
    });
    expect(utilityPlanFormProblems({ ...unreadable, hasBillCredit: false }, ".")).toEqual({});
  });

  it("flags a whole-number field that holds a decimal or letters", () => {
    expect(utilityPlanFormProblems({ ...valid, minUsageThreshold: "1.5" }, ".").minUsageThreshold).toBe(UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber);
    expect(utilityPlanFormProblems({ ...valid, downloadMbps: "fast" }, ".").downloadMbps).toBe(UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber);
  });

  it("keeps the term between 1 and 600 months", () => {
    expect(utilityPlanFormProblems({ ...valid, termMonths: "0" }, ".").termMonths).toBe(UTILITY_PLAN_FORM_PROBLEMS.termOutOfRange);
    expect(utilityPlanFormProblems({ ...valid, termMonths: "601" }, ".").termMonths).toBe(UTILITY_PLAN_FORM_PROBLEMS.termOutOfRange);
    expect(utilityPlanFormProblems({ ...valid, termMonths: "12.5" }, ".").termMonths).toBe(UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber);
    expect(utilityPlanFormProblems({ ...valid, termMonths: "1" }, ".").termMonths).toBeUndefined();
    expect(utilityPlanFormProblems({ ...valid, termMonths: "600" }, ".").termMonths).toBeUndefined();
  });

  it("rejects a term that ends before the service starts, and accepts the same day", () => {
    const form = { ...valid, serviceStartDate: "2026-02-01" };
    expect(utilityPlanFormProblems({ ...form, termEndDate: "2026-01-31" }, ".").termEndDate).toBe(UTILITY_PLAN_FORM_PROBLEMS.endBeforeStart);
    expect(utilityPlanFormProblems({ ...form, termEndDate: "2026-02-01" }, ".").termEndDate).toBeUndefined();
    expect(utilityPlanFormProblems({ ...valid, termEndDate: "2026-01-31" }, ".").termEndDate).toBeUndefined();
  });

  it("rejects a rate above the server's ceiling, which is dollars entered where cents belong", () => {
    expect(utilityPlanFormProblems({ ...valid, energyCharge: "1000" }, ".").energyCharge).toBe(UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh("."));
    expect(utilityPlanFormProblems({ ...valid, tduCharge: "999.9999" }, ".").tduCharge).toBeUndefined();
    expect(utilityPlanFormProblems({ ...valid, avgPrice: "1500.5" }, ".").avgPrice).toBe(UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh("."));
  });

  it("rejects a speed above the server's ceiling but not a data cap", () => {
    expect(utilityPlanFormProblems({ ...valid, downloadMbps: "100001" }, ".").downloadMbps).toBe(UTILITY_PLAN_FORM_PROBLEMS.speedTooHigh);
    expect(utilityPlanFormProblems({ ...valid, uploadMbps: "100000" }, ".").uploadMbps).toBeUndefined();
    expect(utilityPlanFormProblems({ ...valid, dataCapGb: "5000000" }, ".").dataCapGb).toBeUndefined();
  });

  it("accepts every value the edit form seeds from a saved plan", () => {
    expect(utilityPlanFormProblems(toUtilityPlanFormValues(makeDetail(), "."), ".")).toEqual({});
  });

  describe("money typed the way each phone types it", () => {
    const DOLLAR_FIELD_CENTS = {
      monthlyBase: "monthly_base_charge_cents",
      etf: "early_termination_fee_cents",
      minUsageFee: "min_usage_fee_cents",
      postPromoMonthly: "post_promo_monthly_cents",
      equipmentFeeMonthly: "equipment_fee_monthly_cents",
    } as const;

    it.each(Object.keys(DOLLAR_FIELD_CENTS) as (keyof typeof DOLLAR_FIELD_CENTS)[])("reads %s on a decimal-comma phone", (field) => {
      const form = { ...valid, termEndDate: "2027-01-01", [field]: "12,50" };
      expect(utilityPlanFormProblems(form, ",")).toEqual({});
      expect(toUtilityPlanFields(form, ",")[DOLLAR_FIELD_CENTS[field]]).toBe(1250);
    });

    it("reads a pasted $1,250.00 on a decimal-point phone and 1.250,50 on a decimal-comma phone", () => {
      expect(utilityPlanFormProblems({ ...valid, etf: "$1,250.00" }, ".")).toEqual({});
      expect(toUtilityPlanFields({ ...valid, etf: "$1,250.00" }, ".").early_termination_fee_cents).toBe(125000);
      expect(toUtilityPlanFields({ ...valid, etf: "1.250,50" }, ",").early_termination_fee_cents).toBe(125050);
    });

    it("refuses a comma amount it could misread on a decimal-point phone, naming the device separator", () => {
      expect(utilityPlanFormProblems({ ...valid, etf: "1.250" }, ".").etf).toBe(UTILITY_PLAN_FORM_PROBLEMS.notDollars("."));
      expect(utilityPlanFormProblems({ ...valid, etf: "abc" }, ",").etf).toBe("Enter a dollar amount, like 150,00.");
    });

    it("says a negative dollar amount is negative, and still refuses it", () => {
      expect(utilityPlanFormProblems({ ...valid, etf: "-5" }, ".").etf).toBe(UTILITY_PLAN_FORM_PROBLEMS.negativeDollars);
    });

    it("checks the bill credit amount the same way, only while the credit is claimed", () => {
      const credit = { ...valid, hasBillCredit: true, billCreditAmount: "50,25", billCreditThreshold: "1000" };
      expect(utilityPlanFormProblems(credit, ",")).toEqual({});
      expect(toUtilityPlanFields(credit, ",").bill_credit_amount_cents).toBe(5025);
    });

    it("round-trips a saved plan on a decimal-comma phone", () => {
      const plan = makeDetail();
      expect(toUtilityPlanFields(toUtilityPlanFormValues(plan, ","), ",")).toEqual(toUtilityPlanFields(toUtilityPlanFormValues(plan, "."), "."));
    });
  });
});

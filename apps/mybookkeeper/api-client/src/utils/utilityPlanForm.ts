import type { UtilityPlanDetail } from "../types/utility/utility-plan-detail";
import type { UtilityPlanFieldsPayload } from "../types/utility/utility-plan-fields-payload";
import {
  UTILITY_PLAN_FORM_PROBLEMS,
  UTILITY_PLAN_MBPS_MAX,
  UTILITY_PLAN_RATE_MAX_CENTS,
  UTILITY_PLAN_RATE_MAX_DECIMALS,
  UTILITY_PLAN_TERM_MONTHS_MAX,
  UTILITY_PLAN_TERM_MONTHS_MIN,
} from "../constants/utilityPlanForm";
import type { UtilityPlanFormProblems } from "../types/utility/utility-plan-form-problems";
import type { UtilityPlanFormValues } from "../types/utility/utility-plan-form-values";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { centsToFixedMoneyText } from "./centsToFixedMoneyText";
import { isNegativeMoneyText, moneyTextToCents } from "./moneyTextToCents";
import { normalizeDecimalText } from "@platform/core/utils/normalizeDecimalText";

/**
 * Conversions between a utility plan and the form that edits it.
 *
 * Kept pure and separate from the dialogs so both the add and the edit flow
 * produce byte-identical payloads from the same field values — a rate that
 * survives creation must survive an edit too.
 */

/** A blank form. Electricity/fixed is the case the operator records most. */
export const EMPTY_UTILITY_PLAN_FORM: UtilityPlanFormValues = {
  serviceType: "electricity",
  rateType: "fixed",
  providerName: "",
  planName: "",
  accountNumber: "",
  energyCharge: "",
  tduCharge: "",
  avgPrice: "",
  monthlyBase: "",
  termMonths: "",
  serviceStartDate: "",
  termEndDate: "",
  etf: "",
  hasBillCredit: false,
  billCreditAmount: "",
  billCreditThreshold: "",
  minUsageFee: "",
  minUsageThreshold: "",
  postPromoMonthly: "",
  equipmentFeeMonthly: "",
  downloadMbps: "",
  uploadMbps: "",
  dataCapGb: "",
};

/** ``""`` → null so an untouched field is absent rather than zero. */
function optionalText(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

function toInt(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

function intToInputString(value: number | null): string {
  return value === null ? "" : String(value);
}

/**
 * ``"11.6000"`` → ``"11.6"``.
 *
 * A number input normalizes its own value on edit, so seeding it with the
 * padded form makes an untouched field look dirty. The trimmed string is
 * numerically identical, and the backend's four-decimal limit is a maximum.
 */
function rateToInputString(value: string | null): string {
  if (value === null || value.trim() === "") return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(parsed) : "";
}

/** Prefill the form from a saved plan; dollar amounts use the keypad's own decimal mark so what is typed next is read as typed. */
export function toUtilityPlanFormValues(plan: UtilityPlanDetail, decimalSeparator: DecimalSeparator): UtilityPlanFormValues {
  const dollars = (cents: number | null): string => (cents === null ? "" : centsToFixedMoneyText(cents, decimalSeparator));
  return {
    serviceType: plan.service_type,
    rateType: plan.rate_type,
    providerName: plan.provider_name,
    planName: plan.plan_name ?? "",
    accountNumber: plan.account_number ?? "",
    energyCharge: rateToInputString(plan.energy_charge_cents_per_kwh),
    tduCharge: rateToInputString(plan.tdu_charge_cents_per_kwh),
    avgPrice: rateToInputString(plan.avg_price_cents_per_kwh_at_1000),
    monthlyBase: dollars(plan.monthly_base_charge_cents),
    termMonths: intToInputString(plan.term_months),
    serviceStartDate: plan.service_start_date ?? "",
    termEndDate: plan.term_end_date ?? "",
    etf: dollars(plan.early_termination_fee_cents),
    hasBillCredit: plan.has_bill_credit,
    billCreditAmount: dollars(plan.bill_credit_amount_cents),
    billCreditThreshold: intToInputString(plan.bill_credit_threshold_kwh),
    minUsageFee: dollars(plan.min_usage_fee_cents),
    minUsageThreshold: intToInputString(plan.min_usage_threshold_kwh),
    postPromoMonthly: dollars(plan.post_promo_monthly_cents),
    equipmentFeeMonthly: dollars(plan.equipment_fee_monthly_cents),
    downloadMbps: intToInputString(plan.download_mbps),
    uploadMbps: intToInputString(plan.upload_mbps),
    dataCapGb: intToInputString(plan.data_cap_gb),
  };
}

/** The fields both requests share, as the API wants them. */
export function toUtilityPlanFields(
  values: UtilityPlanFormValues,
  decimalSeparator: DecimalSeparator,
): UtilityPlanFieldsPayload {
  const cents = (text: string): number | null => moneyTextToCents(text, decimalSeparator) ?? null;
  // Blank, or text the form check already refused, is no rate rather than a guessed one.
  const rate = (text: string): string | null => rateText(text, decimalSeparator) || null;
  return {
    service_type: values.serviceType,
    rate_type: values.rateType,
    provider_name: values.providerName.trim(),
    plan_name: optionalText(values.planName),
    account_number: optionalText(values.accountNumber),
    // Rates stay strings end-to-end so 5.3509 survives intact.
    energy_charge_cents_per_kwh: rate(values.energyCharge),
    tdu_charge_cents_per_kwh: rate(values.tduCharge),
    avg_price_cents_per_kwh_at_1000: rate(values.avgPrice),
    monthly_base_charge_cents: cents(values.monthlyBase),
    term_months: toInt(values.termMonths),
    service_start_date: values.serviceStartDate || null,
    term_end_date: values.termEndDate || null,
    early_termination_fee_cents: cents(values.etf),
    has_bill_credit: values.hasBillCredit,
    bill_credit_amount_cents: values.hasBillCredit
      ? cents(values.billCreditAmount)
      : null,
    bill_credit_threshold_kwh: values.hasBillCredit
      ? toInt(values.billCreditThreshold)
      : null,
    min_usage_fee_cents: cents(values.minUsageFee),
    min_usage_threshold_kwh: toInt(values.minUsageThreshold),
    // Sent whatever the service type is, unlike the bill-credit pair above.
    // That pair MUST be dropped when its toggle is off or the row violates
    // ``chk_utility_plan_bill_credit_complete``; these have no such constraint,
    // so gating them on the service type would silently erase an internet
    // plan's speeds the moment someone corrected its service to electricity.
    // The inputs are hidden for services they don't describe, not cleared.
    post_promo_monthly_cents: cents(values.postPromoMonthly),
    equipment_fee_monthly_cents: cents(values.equipmentFeeMonthly),
    download_mbps: toInt(values.downloadMbps),
    upload_mbps: toInt(values.uploadMbps),
    data_cap_gb: toInt(values.dataCapGb),
  };
}

const DOLLAR_FIELDS = ["monthlyBase", "etf", "minUsageFee", "postPromoMonthly", "equipmentFeeMonthly"] as const;
const RATE_FIELDS = ["energyCharge", "tduCharge", "avgPrice"] as const;
const WHOLE_NUMBER_FIELDS = ["minUsageThreshold", "downloadMbps", "uploadMbps", "dataCapGb"] as const;
const POSITIVE_ONLY_FIELDS = ["downloadMbps", "uploadMbps", "dataCapGb"] as const;

const SPEED_FIELDS = ["downloadMbps", "uploadMbps"] as const;

const WHOLE = /^\d+$/;

/** A rate in cents as the payload sends it and the form checks it: "" when blank, undefined when unreadable. */
function rateText(value: string, decimalSeparator: DecimalSeparator): string | undefined {
  return normalizeDecimalText(value, decimalSeparator, { maxDecimals: UTILITY_PLAN_RATE_MAX_DECIMALS });
}

/** A filled rate field the payload would silently turn into null, wiping what was stored. */
function rateProblem(value: string, decimalSeparator: DecimalSeparator): string | undefined {
  const rate = rateText(value, decimalSeparator);
  if (rate === undefined) return UTILITY_PLAN_FORM_PROBLEMS.notRate(decimalSeparator);
  return Number(rate) > UTILITY_PLAN_RATE_MAX_CENTS ? UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh(decimalSeparator) : undefined;
}

/** A filled dollar field the payload would silently turn into null, wiping what was stored. */
function dollarsProblem(value: string, decimalSeparator: DecimalSeparator): string | undefined {
  if (moneyTextToCents(value, decimalSeparator) !== undefined) return undefined;
  return isNegativeMoneyText(value, decimalSeparator)
    ? UTILITY_PLAN_FORM_PROBLEMS.negativeDollars
    : UTILITY_PLAN_FORM_PROBLEMS.notDollars(decimalSeparator);
}

function isUnreadableWhole(value: string): boolean {
  const text = value.trim();
  return text !== "" && !WHOLE.test(text);
}

/**
 * Every problem the form has, keyed by the field to point at. The backend rejects
 * the same shapes; catching them here points at the field instead of costing a
 * round trip. A filled field that can't be read as a number is a problem, not a
 * blank: the payload would otherwise send null and wipe the stored value.
 */
export function utilityPlanFormProblems(
  values: UtilityPlanFormValues,
  decimalSeparator: DecimalSeparator,
): UtilityPlanFormProblems {
  const problems: UtilityPlanFormProblems = {};
  if (!values.providerName.trim()) problems.providerName = UTILITY_PLAN_FORM_PROBLEMS.providerRequired;
  for (const field of RATE_FIELDS) {
    const problem = rateProblem(values[field], decimalSeparator);
    if (problem) problems[field] = problem;
  }
  for (const field of DOLLAR_FIELDS) {
    const problem = dollarsProblem(values[field], decimalSeparator);
    if (problem) problems[field] = problem;
  }
  if (isUnreadableWhole(values.termMonths)) {
    problems.termMonths = UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber;
  } else if (values.termMonths.trim() !== "") {
    const months = Number(values.termMonths);
    if (months < UTILITY_PLAN_TERM_MONTHS_MIN || months > UTILITY_PLAN_TERM_MONTHS_MAX) problems.termMonths = UTILITY_PLAN_FORM_PROBLEMS.termOutOfRange;
  }
  // The credit pair is dropped from the payload when its toggle is off, so only a claimed credit is checked.
  if (values.hasBillCredit) {
    if (values.billCreditAmount.trim() === "") problems.billCreditAmount = UTILITY_PLAN_FORM_PROBLEMS.billCreditIncomplete;
    else {
      const problem = dollarsProblem(values.billCreditAmount, decimalSeparator);
      if (problem) problems.billCreditAmount = problem;
    }
    if (values.billCreditThreshold.trim() === "") problems.billCreditThreshold = UTILITY_PLAN_FORM_PROBLEMS.billCreditIncomplete;
    else if (isUnreadableWhole(values.billCreditThreshold)) problems.billCreditThreshold = UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber;
  }
  for (const field of WHOLE_NUMBER_FIELDS) {
    if (isUnreadableWhole(values[field])) problems[field] = UTILITY_PLAN_FORM_PROBLEMS.notWholeNumber;
  }
  // Both dates are real calendar dates from a date input, so ISO strings compare in order.
  if (values.serviceStartDate !== "" && values.termEndDate !== "" && values.termEndDate < values.serviceStartDate) {
    problems.termEndDate = UTILITY_PLAN_FORM_PROBLEMS.endBeforeStart;
  }
  // A price step with no date is one the renewal alert cannot announce, so the
  // table rejects it outright (``chk_utility_plan_post_promo_needs_term_end``).
  if (values.postPromoMonthly.trim() !== "" && values.termEndDate === "") {
    problems.termEndDate = UTILITY_PLAN_FORM_PROBLEMS.postPromoNeedsEnd;
  }
  // Zero is not a speed or a cap — it means "not recorded", which blank
  // already says. The table keeps the two distinct by rejecting zero.
  for (const field of POSITIVE_ONLY_FIELDS) {
    if (!problems[field] && isNotPositive(values[field])) problems[field] = UTILITY_PLAN_FORM_PROBLEMS.notPositive;
  }
  for (const field of SPEED_FIELDS) {
    if (!problems[field] && Number(values[field]) > UTILITY_PLAN_MBPS_MAX) problems[field] = UTILITY_PLAN_FORM_PROBLEMS.speedTooHigh;
  }
  return problems;
}

/** True for a filled-in field that parses to zero or less. Blank is fine. */
function isNotPositive(value: string): boolean {
  const parsed = toInt(value);
  return parsed !== null && parsed <= 0;
}

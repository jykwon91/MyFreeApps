import type { UtilityPlanDraft } from "../types/utility/utility-plan-draft";
import type { UtilityPlanFormValues } from "../types/utility/utility-plan-form-values";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { dollarsInputText, rateInputText, wholeNumberInputText } from "./utilityPlanInputText";
import { UTILITY_PLAN_RATE_TYPES } from "../constants/utilityPlanRateTypes";
import type { UtilityPlanRateType } from "../types/utility/utility-plan-rate-type";
import { UTILITY_SERVICE_TYPES } from "../constants/utilityServiceTypes";
import type { UtilityServiceType } from "../types/utility/utility-service-type";

/**
 * Turning a read document into form state.
 *
 * Pure and separate from the dialog so the merge rule is testable on its own.
 * That rule is the whole point of this module: a draft only ever *fills* the
 * form, it never blanks it. The operator may have typed the account number
 * before reaching for the document, and a field the document didn't state must
 * not erase it.
 */

function asServiceType(value: string | null): UtilityServiceType | null {
  return UTILITY_SERVICE_TYPES.includes(value as UtilityServiceType)
    ? (value as UtilityServiceType)
    : null;
}

function asRateType(value: string | null): UtilityPlanRateType | null {
  return UTILITY_PLAN_RATE_TYPES.includes(value as UtilityPlanRateType)
    ? (value as UtilityPlanRateType)
    : null;
}

/** Every field the form holds, as the draft would set it, or null to leave alone. */
function draftedFields(draft: UtilityPlanDraft, decimalSeparator: DecimalSeparator): Partial<UtilityPlanFormValues> {
  const dollars = (cents: number | null): string | null => dollarsInputText(cents, decimalSeparator);
  const rate = (value: string | null): string | null => rateInputText(value, decimalSeparator);
  const candidates: Partial<Record<keyof UtilityPlanFormValues, unknown>> = {
    serviceType: asServiceType(draft.service_type),
    rateType: asRateType(draft.rate_type),
    providerName: draft.provider_name,
    planName: draft.plan_name,
    accountNumber: draft.account_number,
    energyCharge: rate(draft.energy_charge_cents_per_kwh),
    tduCharge: rate(draft.tdu_charge_cents_per_kwh),
    avgPrice: rate(draft.avg_price_cents_per_kwh_at_1000),
    monthlyBase: dollars(draft.monthly_base_charge_cents),
    termMonths: wholeNumberInputText(draft.term_months),
    serviceStartDate: draft.service_start_date,
    termEndDate: draft.term_end_date,
    etf: dollars(draft.early_termination_fee_cents),
    billCreditAmount: dollars(draft.bill_credit_amount_cents),
    billCreditThreshold: wholeNumberInputText(draft.bill_credit_threshold_kwh),
    minUsageFee: dollars(draft.min_usage_fee_cents),
    minUsageThreshold: wholeNumberInputText(draft.min_usage_threshold_kwh),
    postPromoMonthly: dollars(draft.post_promo_monthly_cents),
    equipmentFeeMonthly: dollars(draft.equipment_fee_monthly_cents),
    downloadMbps: wholeNumberInputText(draft.download_mbps),
    uploadMbps: wholeNumberInputText(draft.upload_mbps),
    dataCapGb: wholeNumberInputText(draft.data_cap_gb),
  };

  const set: Partial<UtilityPlanFormValues> = {};
  for (const [key, value] of Object.entries(candidates)) {
    if (value !== null) {
      Object.assign(set, { [key]: value });
    }
  }
  return set;
}

/**
 * Overlay a draft onto the current form values.
 *
 * ``has_bill_credit`` is the one field taken unconditionally: it is a boolean
 * with no "unknown" state, and the backend only reports true when the document
 * actually said so.
 */
export function applyDraftToForm(
  values: UtilityPlanFormValues,
  draft: UtilityPlanDraft,
  decimalSeparator: DecimalSeparator,
): UtilityPlanFormValues {
  return {
    ...values,
    ...draftedFields(draft, decimalSeparator),
    hasBillCredit: values.hasBillCredit || draft.has_bill_credit,
  };
}

/*
 * ``notes`` is deliberately absent from the fields above.
 *
 * ``PATCH`` applies exactly the keys it is sent, and filling notes here would
 * erase the provenance line the seeded plans carry. It is not dropped either —
 * ``DocumentDraftNotices`` renders it, unedited, as the reader's own account of
 * the document.
 */

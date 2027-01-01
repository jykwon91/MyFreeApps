import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import type { MortgageDraft } from "../types/mortgage/mortgage-draft";
import type { MortgageFormValues } from "../types/mortgage/mortgage-form-values";
import { MORTGAGE_RATE_TYPES } from "../types/mortgage/mortgage-rate-type";
import type { MortgageRateType } from "../types/mortgage/mortgage-rate-type";
import { centsToOptionalMoneyText } from "./centsToOptionalMoneyText";
import { decimalTextForKeypad } from "./decimalTextForKeypad";

/**
 * Turning a read statement into form state.
 *
 * Pure and separate from the dialog so the merge rule is testable on its own.
 * That rule is the whole point: a draft only ever *fills* the form, it never
 * blanks it. The operator may have typed the lender before reaching for the
 * statement, and a field the statement didn't state must not erase it.
 */

function asRateType(value: string | null): MortgageRateType | null {
  return MORTGAGE_RATE_TYPES.includes(value as MortgageRateType)
    ? (value as MortgageRateType)
    : null;
}

function numberToString(value: number | null): string | null {
  return value === null ? null : String(value);
}

function draftedFields(draft: MortgageDraft, decimalSeparator: DecimalSeparator): Partial<MortgageFormValues> {
  const candidates: Partial<Record<keyof MortgageFormValues, unknown>> = {
    lender: draft.lender,
    accountNumber: draft.account_number,
    rateType: asRateType(draft.rate_type),
    interestRate: draft.interest_rate === null ? null : decimalTextForKeypad(draft.interest_rate, decimalSeparator),
    fixedUntil: draft.fixed_until,
    balanceDollars: centsToOptionalMoneyText(draft.current_balance_cents, decimalSeparator),
    statementDate: draft.statement_date,
    originalPrincipalDollars: centsToOptionalMoneyText(draft.original_principal_cents, decimalSeparator),
    maturityDate: draft.maturity_date,
    termMonths: numberToString(draft.term_months),
    monthlyPrincipalDollars: centsToOptionalMoneyText(draft.monthly_principal_cents, decimalSeparator),
    monthlyInterestDollars: centsToOptionalMoneyText(draft.monthly_interest_cents, decimalSeparator),
    monthlyEscrowDollars: centsToOptionalMoneyText(draft.monthly_escrow_cents, decimalSeparator),
  };

  const set: Partial<MortgageFormValues> = {};
  for (const [key, value] of Object.entries(candidates)) {
    if (value !== null) {
      Object.assign(set, { [key]: value });
    }
  }
  return set;
}

/** Overlay a draft onto the current form values. Amounts are written with the keypad's own decimal separator, so what is typed after them is read the way it looks. */
export function applyMortgageDraftToForm(
  values: MortgageFormValues,
  draft: MortgageDraft,
  decimalSeparator: DecimalSeparator,
): MortgageFormValues {
  return { ...values, ...draftedFields(draft, decimalSeparator) };
}

/*
 * ``notes`` is deliberately absent above — same reason as the insurance and
 * utility readers. It is where the operator keeps their own record of the loan,
 * and overwriting it with a model's summary would cost them something they
 * wrote. ``DocumentDraftNotices`` still renders the reader's note, unedited.
 */

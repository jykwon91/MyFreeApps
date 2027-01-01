import { useState } from "react";
import { format } from "date-fns";
import { useLiveSearchParams } from "@platform/ui";
import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import {
  analyzeLoanPayoff,
  orderByRate,
  payoffAmountCents,
  payoffFieldsFromMortgage,
} from "@mybookkeeper/api-client/utils/mortgagePayoffLoan";
import { comparePayoffStarts } from "@mybookkeeper/api-client/utils/mortgagePayoffStarts";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import type { PayoffAmounts } from "@mybookkeeper/api-client/types/mortgage/payoff-amounts";
import type { PayoffLoanFields } from "@mybookkeeper/api-client/types/mortgage/payoff-loan-fields";

function usableAmount(text: string | null): string {
  if (text === null) return "";
  return payoffAmountCents(text, NUMBER_INPUT_DECIMAL_SEPARATOR) === null ? "" : text;
}

/**
 * The calculator's state. The loan and the two amounts live in the URL, so a
 * result survives a reload and can be bookmarked; the figures typed over a
 * loan are kept only while the page is open. ``mortgages`` is never empty.
 */
export function usePayoffCalculator(mortgages: readonly Mortgage[]) {
  const [params, setParams] = useLiveSearchParams();
  const [extra, setExtraText] = useState(() => usableAmount(params.get("extra")));
  const [lump, setLumpText] = useState(() => usableAmount(params.get("lump")));
  const [typed, setTyped] = useState<Record<string, Partial<PayoffLoanFields>>>({});

  const ordered = orderByRate(mortgages);
  const loan = ordered.find((mortgage) => mortgage.id === params.get("loan")) ?? ordered[0];

  function setParam(name: string, value: string) {
    setParams(
      (previous) => {
        if (value === "") previous.delete(name);
        else previous.set(name, value);
        return previous;
      },
      { replace: true },
    );
  }

  const extraCents = payoffAmountCents(extra, NUMBER_INPUT_DECIMAL_SEPARATOR);
  const lumpCents = payoffAmountCents(lump, NUMBER_INPUT_DECIMAL_SEPARATOR);
  const amounts: PayoffAmounts = { extraMonthlyCents: extraCents ?? 0, lumpSumCents: lumpCents ?? 0 };
  const today = format(new Date(), "yyyy-MM-dd");
  const analyze = (mortgage: Mortgage) =>
    analyzeLoanPayoff(mortgage, typed[mortgage.id] ?? {}, amounts, NUMBER_INPUT_DECIMAL_SEPARATOR, today);

  return {
    loan,
    selectLoan: (id: string) => setParam("loan", id),
    extra,
    setExtra: (text: string) => {
      setExtraText(text);
      setParam("extra", text);
    },
    extraError: extraCents === null ? "Enter an amount like 200" : undefined,
    lump,
    setLump: (text: string) => {
      setLumpText(text);
      setParam("lump", text);
    },
    lumpError: lumpCents === null ? "Enter an amount like 5000" : undefined,
    hasAmount: amounts.extraMonthlyCents > 0 || amounts.lumpSumCents > 0,
    fields: { ...payoffFieldsFromMortgage(loan, NUMBER_INPUT_DECIMAL_SEPARATOR), ...typed[loan.id] },
    isBalanceTyped: typed[loan.id]?.balance !== undefined,
    hasTypedFields: typed[loan.id] !== undefined,
    setField: (name: keyof PayoffLoanFields, value: string) =>
      setTyped((current) => ({ ...current, [loan.id]: { ...current[loan.id], [name]: value } })),
    resetFields: () =>
      setTyped((current) => {
        const rest = { ...current };
        delete rest[loan.id];
        return rest;
      }),
    analysis: analyze(loan),
    loans: ordered,
    analyze,
    startComparison: comparePayoffStarts(mortgages, typed, amounts, NUMBER_INPUT_DECIMAL_SEPARATOR, today),
  };
}

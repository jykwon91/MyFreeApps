import type { PayoffComparison } from "./payoff-comparison";
import type { PayoffFieldProblems } from "./payoff-field-problems";

/** What the calculator can say about one loan with the figures it has. */
export type PayoffAnalysis =
  | { kind: "incomplete"; problems: PayoffFieldProblems }
  | { kind: "payment_too_low"; monthlyInterestCents: number }
  | {
      kind: "ready";
      comparison: PayoffComparison;
      /** ISO date of the month the loan is paid off, without and with the extra money. */
      payoffDateWithout: string;
      payoffDateWith: string;
      /** The recorded maturity date is far from the computed one, so an input is likely wrong. */
      maturityMismatch: boolean;
    };

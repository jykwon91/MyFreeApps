import type { PayoffFieldProblems } from "./payoff-field-problems";

/** A loan's figures brought up to today, or why they can't be. */
export type PayoffLoanTerms =
  | { kind: "incomplete"; problems: PayoffFieldProblems }
  | { kind: "payment_too_low"; monthlyInterestCents: number }
  | {
      kind: "ready";
      balanceCents: number;
      ratePct: number;
      monthlyPaymentCents: number;
      /** ISO date of the last payment counted as made; the schedule's months follow it. */
      paidThrough: string;
    };

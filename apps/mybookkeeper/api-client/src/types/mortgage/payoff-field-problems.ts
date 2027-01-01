import type { PayoffLoanFields } from "./payoff-loan-fields";

/** Why a typed figure can't be used, per field that has a problem. */
export type PayoffFieldProblems = Partial<Record<keyof PayoffLoanFields, string>>;

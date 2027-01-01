import type { PayoffTerms } from "./payoff-terms";

/** One loan's share of a plan that pays several together. */
export type PayoffPlanLoan = Pick<PayoffTerms, "balanceCents" | "ratePct" | "monthlyPaymentCents">;

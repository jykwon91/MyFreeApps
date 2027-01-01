import type { PayoffStart } from "./payoff-start";

export interface PayoffStartComparison {
  /** Required payments only, each freed payment rolled on. ``null`` when no loan can be computed. */
  baseline: { debtFreeDate: string } | null;
  /** Largest saving first. Loans that can't be computed are not listed. */
  starts: PayoffStart[];
}

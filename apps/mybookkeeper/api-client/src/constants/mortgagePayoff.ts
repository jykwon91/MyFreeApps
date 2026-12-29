/** A schedule longer than this (100 years) is treated as never paying off. */
export const PAYOFF_MAX_MONTHS = 1200;

/** How far the computed payoff can sit from the recorded maturity date before the inputs look wrong. */
export const PAYOFF_MATURITY_MISMATCH_MONTHS = 12;

/**
 * A balance this small is paid with the payment that leaves it, as a lender folds it into the last one.
 * A payment rounded to the cent otherwise adds a month to a 30-year loan for a few dollars.
 */
export const PAYOFF_FINAL_PAYMENT_ROLLUP_CENTS = 1_000;

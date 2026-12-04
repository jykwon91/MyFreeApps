/**
 * What a payment's keep-overpayment choice looks like right now:
 * - `none`: no choice stored;
 * - `applied`: the kept amount is set aside;
 * - `outdated`: the payment's amount changed since, so it is not applied.
 */
export type KeptOverpaymentState = "none" | "applied" | "outdated";

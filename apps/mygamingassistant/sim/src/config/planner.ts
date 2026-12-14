/** Iterations every job starts with, and the number a borderline comparison is rerun at. */
export const FIRST_ITERATIONS = 3000;
export const RERUN_ITERATIONS = 10_000;
/** A difference counts when its 95% interval is clear of zero and it is at least this share of the baseline. */
export const MIN_RELATIVE_GAIN = 0.005;
/** Two-sided 95% on the mean of the paired differences (thousands of samples, so normal). */
export const CONFIDENCE_Z = 1.96;
export const KEPT_PER_SLOT = 2;

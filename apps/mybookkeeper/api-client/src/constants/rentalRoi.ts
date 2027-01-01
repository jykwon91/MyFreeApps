/** The target cash-on-cash return used when none (or junk) is given. */
export const RENTAL_ROI_DEFAULT_TARGET_PCT = 8;
export const RENTAL_ROI_MIN_TARGET_PCT = 0;
export const RENTAL_ROI_MAX_TARGET_PCT = 100;
/** URL search param holding the target return. */
export const RENTAL_ROI_TARGET_PARAM = "target";
/** Wait this long after the last keystroke before refetching. */
export const RENTAL_ROI_TARGET_DEBOUNCE_MS = 400;
/** Averages over fewer months than this get a "Based on N months" badge. */
export const RENTAL_ROI_FEW_MONTHS = 3;
/** A typed target: digits with at most one "." or "," mark (a trailing "%" is stripped first). */
export const RENTAL_ROI_TYPED_TARGET = /^(\d*)(?:([.,])(\d*))?$/;
/** Digits after a mark that can only be thousands when the mark is not the keypad's own. */
export const RENTAL_ROI_THOUSANDS_DIGITS = 3;

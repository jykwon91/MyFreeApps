/**
 * What an emptied whole-number field amounts to: nothing (null), a number such as 0, or, for a field that always has a
 * value, the one in use when the field was entered.
 */
export type EmptiedNumber = number | null | "valueOnEntry";

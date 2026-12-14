/**
 * Where an item is: `equipped`, `carried` (bags or bank), `missing` (the data says no),
 * or `unknown` (the data that would say isn't there: no bags file, or no character).
 */
export type OwnershipStatus = "equipped" | "carried" | "missing" | "unknown";

/**
 * Where an item is: `equipped`, `carried` (bags or bank), `mail` (waiting in the mailbox), `missing` (the data
 * says no), or `unknown` (the data that would say isn't there: no bags file, no character, or worn gear not loaded).
 */
export type OwnershipStatus = "equipped" | "carried" | "mail" | "missing" | "unknown";

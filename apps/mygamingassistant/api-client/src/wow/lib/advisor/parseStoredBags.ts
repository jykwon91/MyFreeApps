import { validTime } from "../owned/validTime";
import type { AdvisorBags } from "../../types/advisor/advisorBags";

const COUNTS = ["bags", "bank", "mail", "auctions", "unbound"] as const;

const isCount = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n) && n >= 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validBags(value: unknown): value is AdvisorBags {
  if (!isRecord(value) || typeof value.character !== "string" || !validTime(value.savedAt) || !isRecord(value.items)) return false;
  return Object.values(value.items).every((entry) => isRecord(entry) && COUNTS.every((key) => isCount(entry[key])));
}

/** What was stored as the bags, character by character: an entry that isn't the shape we wrote is dropped, not trusted. */
export function parseStoredBags(raw: unknown): Record<string, AdvisorBags> {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, entry]) => validBags(entry))) as Record<string, AdvisorBags>;
}

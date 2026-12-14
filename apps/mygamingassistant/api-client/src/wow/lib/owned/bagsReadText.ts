import { bagsStale } from "./bagsStale";
import { validTime } from "./validTime";
import { relativeTime } from "../serverStatusTime";
import type { BagsReadText } from "../../types/owned/bagsReadText";

/** "Bags and bank last read 3 days ago" and whether that is old enough to doubt; null when the time can't be read. Pure. */
export function bagsReadText(savedAt: number, now: number): BagsReadText | null {
  if (!validTime(savedAt)) return null;
  return { text: `Bags and bank last read ${relativeTime(new Date(savedAt).toISOString(), now)}`, stale: bagsStale(savedAt, now) };
}

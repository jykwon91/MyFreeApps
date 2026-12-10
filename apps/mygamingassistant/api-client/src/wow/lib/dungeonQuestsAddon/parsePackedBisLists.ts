import { isRecord } from "@platform/core/utils/isRecord";
import type { PackedBisLists } from "../../types/dungeonQuestsAddon/packedBisLists";

function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** The stored `PackedBisLists`, or null when it's missing or not that shape. */
export function parsePackedBisLists(raw: unknown): PackedBisLists | null {
  if (!isRecord(raw) || !isTime(raw.packedAt) || !isRecord(raw.lists)) return null;
  const lists: Record<string, number> = {};
  for (const [id, updatedAt] of Object.entries(raw.lists)) {
    if (isTime(updatedAt)) lists[id] = updatedAt;
  }
  return { packedAt: raw.packedAt, lists };
}

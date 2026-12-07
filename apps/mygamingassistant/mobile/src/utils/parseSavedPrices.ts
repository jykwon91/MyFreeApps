import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import { SAVED_PRICES_VERSION } from "../constants/wowPrices";
import type { SavedPrices } from "../types/SavedPrices";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A saved house read back, or null when it isn't this build's or version's, isn't the house asked for, or lacks the
 * shape the price mapper reads. The build is the real guard against an older shape; the checks here are for a damaged file.
 */
export function parseSavedPrices(text: string | null, build: string, house: PriceHouse): SavedPrices | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.version !== SAVED_PRICES_VERSION || raw.build !== build) return null;
  const { savedAt, response } = raw;
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt) || !isRecord(response)) return null;
  const hasShape =
    response.server === house.server &&
    response.faction === house.faction &&
    (response.source_updated_at === null || typeof response.source_updated_at === "string") &&
    Array.isArray(response.columns) &&
    Array.isArray(response.items);
  if (!hasShape) return null;
  return { version: SAVED_PRICES_VERSION, build, savedAt, response: response as unknown as PriceListResponse };
}

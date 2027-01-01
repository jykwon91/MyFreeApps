import type { MinimapPinMode } from "../types/MinimapPinMode";

/** The website's `?pins=`: stand, target or both; "off" is no pins; absent or anything else is both. */
export function parsePinMode(raw: string | string[] | undefined): MinimapPinMode | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "stand" || value === "target" || value === "both") return value;
  if (value === "off") return null;
  return "both";
}

/** The address value for a mode; off is written out, since an absent value means both. */
export function pinModeParam(mode: MinimapPinMode | null): string {
  return mode ?? "off";
}

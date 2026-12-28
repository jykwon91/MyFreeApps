import type { ChipTone } from "../types/entry/chip-tone";

export const CHIP_TONE = {
  PENDING: "pending",
  FILED: "filed",
  UNSORTED: "unsorted",
  STALLED: "stalled",
} as const satisfies Record<string, ChipTone>;

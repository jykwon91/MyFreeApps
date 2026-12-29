import type { ChipTone as MobileChipTone } from "@platform/mobile";
import type { ChipTone } from "@myquicklist/api-client/types/entry/chip-tone";

/** A note chip's colour on the phone, as on the web: never the error colour, since an unsorted note just waits on a choice. */
export const CHIP_TONE_COLORS: Readonly<Record<ChipTone, MobileChipTone>> = {
  pending: "neutral",
  filed: "info",
  unsorted: "warning",
  stalled: "neutral",
  queued: "neutral",
};
